import { mancanoDs, type RigaFabbisogno } from "@/domain/personale/fabbisogno";

/**
 * Una station con la regola di `mancanoDs` (la stessa di «In breve» e della panoramica), più due cose che servono a non dire
 * un «Sì» più largo di quello che il sito sa: le settimane senza rotte previste e le persone in meno sotto la soglia.
 */
export type StationPersone = { ds: string } & Pick<ReturnType<typeof mancanoDs>, "settimana" | "mancano" | "rinnovi"> & {
  /** le settimane guardate, in ordine: `rotte` = c'è il forecast */ settimane: { settimana: string; rotte: boolean }[];
  /** persone in meno anche rinnovando tutti, ma dentro l'errore del conto (nessun allarme): 0 = nessuna */ dentroErrore: number;
};
export type RispostaPersone = {
  stato: "no" | "rinnovi" | "si" | "non-so"; parola: string; testo: string;
  /** le station di cui il sito non sa dire */ nota: string | null;
  /** le station in cui il conto dà qualche persona in meno, ma sotto la soglia */ errore: string | null;
  /** true = la risposta vale solo per una parte delle station o delle settimane: niente verde pieno */ parziale: boolean;
  mancano: number | null; rinnovi: number;
};

const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const uno = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}`);

export function stationPersone(ds: string, righe: (RigaFabbisogno & { allarme: boolean })[]): StationPersone {
  const m = mancanoDs(righe);
  return {
    ds, settimana: m.settimana, mancano: m.mancano, rinnovi: m.rinnovi,
    settimane: righe.map((r) => ({ settimana: r.settimana, rotte: r.rotte > 0 })),
    dentroErrore: m.allarme ? 0 : Math.max(0, ...righe.filter((r) => r.rotte > 0).map((r) => Math.ceil(r.mancanoConRinnovi))),
  };
}

/** Quante caselle station × settimana non hanno le rotte previste, tra le station che hanno almeno una settimana. */
export const caselleSenzaRotte = (xs: StationPersone[]) => xs.filter((x) => x.mancano !== null).reduce((a, x) => a + x.settimane.filter((s) => !s.rotte).length, 0);

/** Fin dove vale la risposta, quando il forecast non copre tutte le settimane: null = le copre tutte. */
function limite(note: StationPersone[]): string | null {
  if (!caselleSenzaRotte(note)) return null;
  const settimane = [...new Set(note.flatMap((x) => x.settimane.map((s) => s.settimana)))].sort();
  const i = settimane.findIndex((w) => note.some((x) => !x.settimane.find((s) => s.settimana === w)?.rotte));
  return i > 0 ? `Vale fino alla settimana dal ${gm(settimane[i - 1])}: dopo mi mancano le rotte previste${note.length > 1 && note.some((x) => x.settimane.slice(i).some((s) => s.rotte)) ? " di qualche station" : ""}.` : "Vale solo per le settimane di cui ho le rotte previste.";
}

/**
 * La risposta in testa a Persone per le rotte. «Sì, bastano» senza altro solo quando non serve nemmeno un rinnovo: l'allarme
 * scatta solo se mancano persone anche rinnovando tutti i contratti in scadenza, quindi senza allarmi possono servire rinnovi.
 * Senza i contratti dei somministrati (`stdLetto` false) non si risponde: mezza squadra è sconosciuta.
 */
export function rispostaPersone(xs: StationPersone[], stdLetto = true): RispostaPersone {
  const nonSo = (testo: string): RispostaPersone => ({ stato: "non-so", parola: "Non so dirlo:", testo, nota: null, errore: null, parziale: true, mancano: null, rinnovi: 0 });
  if (!stdLetto) return nonSo("non riesco a leggere i contratti dei somministrati.");
  const note = xs.filter((x) => x.mancano !== null), senza = xs.filter((x) => x.mancano === null).map((x) => x.ds);
  if (!note.length) return nonSo("mi mancano le rotte previste da Amazon, o quelle fatte, di tutte le station.");
  const corte = note.filter((x) => x.mancano! > 0).sort((a, b) => b.mancano! - a.mancano!);
  const mancano = corte.reduce((a, x) => a + x.mancano!, 0), rinnovi = note.reduce((a, x) => a + x.rinnovi, 0);
  const nota = senza.length ? `Di ${elenco(senza)} non so dirlo: mi mancano le rotte previste o quelle fatte.` : null;
  const poche = note.filter((x) => x.dentroErrore > 0), anche = poche.some((x) => x.rinnovi > 0) ? " anche con i rinnovi" : "";
  const errore = !poche.length ? null : poche.length === 1
    ? `A ${poche[0].ds} il conto ne dà ${poche[0].dentroErrore} in meno${anche}, ma è dentro l'errore del conto.`
    : `In queste station il conto ne dà qualcuna in meno${anche}, ma è dentro l'errore del conto: ${elenco(poche.map((x) => `${x.ds} (${x.dentroErrore})`))}.`;
  const fino = limite(note), dove = senza.length ? "nelle station che posso guardare" : "", conFino = (t: string) => (fino ? `${t} ${fino}` : t);
  const comune = { nota, errore, parziale: !!fino || senza.length > 0, mancano, rinnovi };
  if (mancano > 0) {
    const p = corte[0], quando = p.settimana ? ` nella settimana dal ${gm(p.settimana)}` : "";
    const testo = `${mancano === 1 ? "manca" : "mancano"} ${uno(mancano, "persona", "persone")} ${corte.length === 1 ? `a ${p.ds}${quando}` : `in ${corte.length} station`}, anche rinnovando tutti i contratti in scadenza.${corte.length > 1 ? ` Il buco più grande è a ${p.ds}: ${uno(p.mancano!, "persona", "persone")}${quando}.` : ""}`;
    return { stato: "no", parola: "No:", testo: conFino(testo), ...comune };
  }
  if (rinnovi > 0) return { stato: "rinnovi", parola: "Sì, ma solo se rinnovi", testo: conFino(`almeno ${uno(rinnovi, "contratto", "contratti")} di somministrati tra quelli in scadenza${dove && `, ${dove}`}.`), ...comune };
  return { stato: "si", parola: "Sì,", testo: conFino(`${dove && `${dove} `}bastano le persone di oggi: nessun rinnovo è indispensabile.`), ...comune };
}

/** L'ultima frase del riassunto della tabella settimana per settimana: «nessuna» si dice solo di quello che si è guardato. */
export function fraseScoperte(risposta: RispostaPersone, scoperte: number, senzaRotte: number): string {
  if (risposta.stato === "non-so") return "Non posso dire quali settimane sono scoperte.";
  const manca = senzaRotte ? ` In ${uno(senzaRotte, "casella", "caselle")} mi mancano le rotte previste.` : "";
  return `${scoperte ? `In rosso ${scoperte === 1 ? "la settimana scoperta" : `le ${scoperte} settimane scoperte`}.` : senzaRotte || risposta.nota ? "Nessuna settimana scoperta tra quelle che posso guardare." : "Nessuna settimana scoperta."}${manca}`;
}
