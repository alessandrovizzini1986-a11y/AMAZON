/**
 * Le frasi della pagina «Numeri per la riunione»: si leggono ad alta voce così come sono, in riunione, con il numero dentro e senza sigle. Una frase è
 * una fila di pezzi: il testo e, dove serve, il tono («su» verde, «giu» rosso, «forte»); la stessa fila diventa il testo da copiare.
 * Se manca un dato la frase lo dice e il confronto non si fa: mai una risposta sicura su un pezzo solo. Puro.
 */
import { tondo } from "@/domain/gls/penali";
import type { PeriodoAmazon, PeriodoGls } from "@/lib/riunione";
import { elenco, giornoMese as giorno, ilGiorno, scarto, type FurgoniDs, type PenaliMese, type TesteSettimana } from "@/domain/riunione";

export { giorno };
export type Pezzo = string | { t: string; tono: "su" | "giu" | "forte" };
export const inTesto = (xs: readonly Pezzo[]): string => xs.map((x) => (typeof x === "string" ? x : x.t)).join("");

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const nomeMese = (m: string) => MESI[Number(m.slice(5, 7)) - 1];
export const maiuscola = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const gg = (d: string) => Number(d.slice(8, 10));
const alGiorno = (d: string) => (gg(d) === 8 || gg(d) === 11 ? `all'${giorno(d)}` : `al ${giorno(d)}`);
export const tra = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? `${gg(a)}–${gg(b)} ${nomeMese(a)}` : `${giorno(a)} – ${giorno(b)}`);
export const num = (x: number | null | undefined, d = 0) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: d, useGrouping: "always" }));
/** 1.121.898 → «1 milione e 122 mila euro», come si dice a voce. */
export function euroVoce(x: number): string {
  const k = Math.round(x / 1000);
  if (k < 1) return `${num(x)} euro`;
  if (k < 1000) return `${k} mila euro`;
  const m = Math.floor(k / 1000), r = k % 1000;
  return `${m === 1 ? "1 milione" : `${m} milioni`}${r ? ` e ${r} mila euro` : " di euro"}`;
}
/** Nelle tabelle: «1.122 mila». */
export const euroCorto = (x: number | null) => (x === null ? "—" : Math.abs(x) >= 1000 ? `${num(x / 1000)} mila` : num(x));
export const quanto = (n: number, euro = false, d = 0) => (euro ? (Math.abs(n) >= 1e6 ? (Math.round(Math.abs(n) / 1e5) === 10 ? "1 milione" : `${num(Math.abs(n) / 1e6, 1)} milioni`) : Math.abs(n) >= 1000 ? `${num(Math.abs(n) / 1000)} mila` : num(Math.abs(n))) : num(Math.abs(n), d));
/** «134 in più» in verde, «189 in meno» in rosso, sempre con la parola; null se manca uno dei due. */
export function differenza(ora: number | null, allora: number | null, o: { euro?: boolean; d?: number } = {}): Pezzo | null {
  const s = scarto(ora, allora); if (!s) return null;
  // la differenza è quella dei due numeri come si leggono: chi rifà il conto a mano deve trovarla uguale
  const passo = o.euro ? 1000 : 1 / 10 ** (o.d ?? 0), arr = (x: number) => Math.round(x / passo), n = Math.round((arr(ora!) - arr(allora!)) * passo * 1e6) / 1e6;
  return n === 0 ? "uguale" : { t: `${quanto(n, o.euro, o.d)} in ${n > 0 ? "più" : "meno"}`, tono: n > 0 ? "su" : "giu" };
}
/** La stessa differenza senza verde né rosso: per i furgoni che servono «in più» non è un bene. */
export const senzaVoto = (d: Pezzo | null): Pezzo | null => (d === null || typeof d === "string" ? d : d.t);
export function percento(ora: number | null, allora: number | null): string {
  const p = scarto(ora, allora)?.pct; if (p === null || p === undefined) return "";
  return `${p > 0 ? "+" : p < 0 ? "−" : ""}${num(Math.abs(p), Math.abs(p) >= 10 ? 0 : 1)}%`;
}
const forte = (t: string): Pezzo => ({ t, tono: "forte" });
/** «189 in meno del previsto e 134 in più di un anno fa»; vuoto se non c'è nessun confronto. */
function confronti(voci: { ora: number | null; allora: number | null; di: string; diUguale: string }[], o: { euro?: boolean; d?: number } = {}): Pezzo[] {
  const xs = voci.map((v) => ({ v, d: differenza(v.ora, v.allora, o) })).filter((x) => x.d !== null);
  return xs.flatMap((x, i) => [...(i === 0 ? [] : i === xs.length - 1 ? [" e "] : [", "]), ...(x.d === "uguale" ? [`come ${x.v.diUguale}`] : [x.d!, ` ${x.v.di}`])] as Pezzo[]);
}

// ───────────────────────── Amazon ─────────────────────────
const eMese = (p: { chiave: string }) => p.chiave.length === 7;
export function nomePeriodo(p: Pick<PeriodoAmazon, "chiave" | "stato">, posto: number): string {
  if (eMese(p)) return maiuscola(nomeMese(p.chiave));
  return posto === -1 ? "Settimana scorsa" : posto === 0 ? "Questa settimana" : posto === 1 ? "Settimana prossima" : `Settimana del ${giorno(p.chiave)}`;
}
const quando = (p: Pick<PeriodoAmazon, "chiave">, posto: number) => (eMese(p) ? `${/^[aeiou]/.test(nomeMese(p.chiave)) ? "Ad" : "A"} ${nomeMese(p.chiave)}` : posto === -1 ? "La settimana scorsa" : posto === 0 ? "Questa settimana" : posto === 1 ? "La settimana prossima" : `Nella settimana del ${giorno(p.chiave)}`);

/** Un periodo finito a cui mancano le rotte di qualche station: il numero è un pezzo. In uno ancora in corso al loro posto vale il previsto. */
export const incompleto = (p: PeriodoAmazon) => p.stato === "finita" && p.senza.length > 0;
export function frasiAmazon(p: PeriodoAmazon, posto: number): Pezzo[][] {
  const { rotte: r, euro: e, massime: m } = p, q = quando(p, posto), out: Pezzo[][] = [];
  if (incompleto(p)) return [r.ora === null ? [`${q}: `, forte(`mancano ancora le rotte di ${elenco(p.senza)}`), ". Il totale non lo so dire."] : [`${q} ho `, forte(`${num(r.ora)} rotte fatte`), `, ma `, forte(`mancano ancora quelle di ${elenco(p.senza)}`), ": il numero è incompleto e non lo confronto."]];
  if (r.ora === null) return [[`${q}: non ho ancora le rotte, né fatte né previste.`]];
  const cR = confronti([{ ora: r.ora, allora: r.previste, di: "del previsto", diUguale: "previsto" }, { ora: r.ora, allora: r.annoFa, di: "di un anno fa", diUguale: "un anno fa" }]);
  const coda = (c: Pezzo[]): Pezzo[] => (c.length ? [": ", ...c, "."] : ["."]);
  if (p.stato === "finita") out.push([`${q} abbiamo fatto `, forte(`${num(r.ora)} rotte`), ...coda(cR)]);
  else if (p.stato === "in corso") out.push([eMese(p) ? `${maiuscola(nomeMese(p.chiave))} chiude a circa ` : "Questa settimana chiude a circa ", forte(`${num(r.ora)} rotte`), r.fatte ? `, ${num(r.fatte)} già fatte` : "", ...coda(cR)]);
  else out.push([`${q} ci aspettiamo `, forte(`${num(r.ora)} rotte`), r.da !== null && r.a !== null ? `, tra ${num(r.da)} e ${num(r.a)}` : "", ...coda(cR), ...(r.dalloStorico ? [" Amazon non ha ancora dato le sue: è una stima da un anno fa."] : [])]);
  if (p.stato === "in corso" && p.senza.length) out.push([`Il giro non ha ancora letto tutte le rotte${p.senza.length <= 3 ? ` di ${elenco(p.senza)}` : ""}: per quei giorni uso il previsto.`]);
  if (p.giorniSenza > 1) out.push([`Amazon non ha ancora dato le rotte di ${num(p.giorniSenza)} giorni: il totale è un pezzo e non lo confronto.`]);
  if (m.ora !== null) out.push([`${eMese(p) ? "Nelle giornate più piene" : "Nel giorno più pieno"} ${p.stato !== "finita" ? "servono" : m.vere ? "servivano" : "erano previsti"} `, forte(`${num(m.ora)} furgoni`), m.giorno ? ` (${giorno(m.giorno)})` : "", ...coda(confronti([{ ora: m.ora, allora: m.annoFa, di: "di un anno fa", diUguale: "un anno fa" }]).map((x) => senzaVoto(x)!))]);
  if (e.ora !== null) {
    const c = confronti([{ ora: e.ora, allora: e.annoFa, di: "di un anno fa", diUguale: "un anno fa" }], { euro: true });
    out.push([e.tipo === "fattura" ? "Abbiamo fatturato " : p.stato === "finita" ? "La fattura non è ancora completa: la stima è " : "Ci aspettiamo ", forte(euroVoce(e.ora)), ...(c.length ? [": ", ...c, eMese(p) && e.annoFa ? `, quando erano ${euroVoce(e.annoFa)}.` : "."] as Pezzo[] : ["."])]);
  }
  return out;
}
/** Quanto fidarsi della stima, a voce. */
export const fiducia = (p: PeriodoAmazon): string | null =>
  p.stato === "finita" || p.rotte.errore === null ? null : `Quanto fidarsi? Di solito questa stima sbaglia di ${num(Math.max(1, p.rotte.errore))} ${Math.round(p.rotte.errore) <= 1 ? "rotta" : "rotte"} su 100.`;

/** Un riassunto di una riga, per le altre settimane sotto a quella scelta. */
export function riga(p: PeriodoAmazon): Pezzo[] {
  if (incompleto(p)) return [`mancano ${elenco(p.senza)}`];
  if (p.rotte.ora === null) return ["non ho ancora i numeri"];
  const euro = eMese(p), c = euro ? confronti([{ ora: p.euro.ora, allora: p.euro.annoFa, di: "di un anno fa", diUguale: "un anno fa" }], { euro: true }) : confronti([{ ora: p.rotte.ora, allora: p.rotte.previste, di: "del previsto", diUguale: "previsto" }, { ora: p.rotte.ora, allora: p.rotte.annoFa, di: "di un anno fa", diUguale: "un anno fa" }]);
  return [forte(euro && p.euro.ora !== null ? euroVoce(p.euro.ora) : `${num(p.rotte.ora)} rotte`), ...(c.length ? [": ", ...c] as Pezzo[] : [])];
}

export function fraseFurgoni(f: Omit<FurgoniDs, "ds" | "peggio">, per: readonly FurgoniDs[], ds: string | null, conRiconsegne: boolean, nonLetto = false): Pezzo[] {
  if (nonLetto && (f.ho === null || f.servono === null)) return ["Adesso non riesco a leggere i furgoni o le rotte previste: ricarica la pagina tra un minuto."];
  if (f.ho === null || f.servono === null) return ["Non te lo so dire: mi manca ", forte(f.ho === null ? "il numero dei furgoni" : "quante rotte prevede Amazon"), "."];
  const ok = f.avanza! >= 0;
  const testa: Pezzo[] = [forte(ok ? "Oggi sì. " : "No. "), `${ds ? `A ${ds}, nel` : "Nel"} giorno più pieno delle prossime tre settimane ne servono `, forte(num(f.servono)), " e ne abbiamo ", forte(num(f.ho)), ": ", f.avanza === 0 ? "giusti." : { t: `${num(Math.abs(f.avanza!))} in ${ok ? "più" : "meno"}`, tono: ok ? "su" : "giu" }, f.avanza === 0 ? "" : "."];
  if (!conRiconsegne) return [...testa, " Non riesco a leggere le restituzioni in programma: quanti ne restano dopo non lo so dire."];
  if (!f.daRestituire && !f.senzaEsito && !f.arrivi && !f.spostati) return testa;
  const giu = ds ? [] : per.filter((x) => (x.avanzaDopo ?? 0) < 0);
  return [...testa, " Finite le restituzioni in programma ne restano ", forte(num(f.dopo)), ": ", f.avanzaDopo === 0 ? "giusti" : { t: `${num(Math.abs(f.avanzaDopo!))} in ${f.avanzaDopo! > 0 ? "più" : "meno"}`, tono: f.avanzaDopo! > 0 ? "su" : "giu" },
    giu.length ? `. Ma ne mancano ${elenco(giu.map((x) => `${num(-x.avanzaDopo!)} a ${x.ds}`))}.` : "."];
}

/** Persone: una data sola, la prima in cui serve rinnovare; poi quanto diventano. */
export function frasePersone(xs: readonly TesteSettimana[], per: readonly { ds: string; settimane: TesteSettimana[] }[], ds: string | null, meno1: (d: string) => string): Pezzo[] {
  if (!per.length) return ["Adesso non te lo so dire: non riesco a leggere i contratti dei somministrati."];
  const vuote = per.filter((p) => (!ds || p.ds === ds) && !p.settimane.length).map((p) => p.ds), a = ds ? ` a ${ds}` : "";
  if (vuote.length || !xs.length) return [`Non te lo so dire: per ${elenco(vuote)} non ho ancora rotte in fattura, e senza quelle non so quante persone servono per ogni rotta.`];
  const note = xs.filter((x) => x.si), manca = note.find((x) => x.mancano > 0), fino = note.at(-1);
  if (!note.length || !fino) return ["Non te lo so dire: Amazon non ha ancora dato le rotte delle prossime settimane."];
  const limite = note.length < xs.length ? ` Oltre la settimana del ${giorno(fino.domenica)} non lo so: Amazon non ha ancora dato le rotte.` : "";
  if (manca) return [forte("No. "), `Nella settimana del ${giorno(manca.domenica)} ne mancano `, forte(num(manca.mancano)), `${a}, anche rinnovando tutti i contratti`, ds ? "." : `: ${elenco(per.map((p) => ({ ds: p.ds, n: p.settimane.find((s) => s.domenica === manca.domenica)?.mancano ?? 0 })).filter((x) => x.n > 0).map((x) => `${num(x.n)} a ${x.ds}`))}.`, limite];
  const i = xs.findIndex((x) => x.si && x.rinnovi > 0);
  if (i < 0) return note.length < xs.length ? ["Fino alla settimana del ", forte(giorno(fino.domenica)), ` sì: le persone bastano${a} anche senza rinnovare nessun contratto.`, limite] : [forte("Sì. "), `Per le prossime ${xs.length} settimane le persone bastano${a}, anche senza rinnovare nessun contratto.`];
  const w = xs[i], ultima = note.reduce((m, x) => (x.rinnovi >= m.rinnovi ? x : m), w), dove = ds ? [] : per.map((p) => ({ ds: p.ds, n: p.settimane[i]?.rinnovi ?? 0 })).filter((x) => x.n > 0).sort((p, q) => q.n - p.n);
  return [forte(i === 0 ? "No, senza rinnovi. " : "Adesso sì, poi no. "), `Entro ${ilGiorno(meno1(w.domenica))} ${w.rinnovi === 1 ? "va rinnovato" : "vanno rinnovati"} almeno `, forte(`${w.rinnovi === 1 ? "un contratto" : `${num(w.rinnovi)} contratti`}${a}`), dove.length ? `: ${elenco(dove.map((x) => `${num(x.n)} a ${x.ds}`))}.` : ".",
    ultima.rinnovi > w.rinnovi ? ` Diventano ${num(ultima.rinnovi)} per la settimana del ${giorno(ultima.domenica)}.` : "", limite];
}

// ───────────────────────── GLS ─────────────────────────
export const NOME_MEZZO: Record<string, string> = { VAN: "Van", CASSONATO: "Cassonati", SPONDA: "Sponde", MOTRICE: "Motrici", "NON ABBINATO": "Non abbinato", TERZI: "Terzi" };
const UNO: Record<string, string> = { VAN: "Un van", CASSONATO: "Un cassonato", SPONDA: "Una sponda", MOTRICE: "Una motrice", "NON ABBINATO": "Una rotta senza mezzo", TERZI: "Un giro di terzi" };
export const nomeGls = (p: PeriodoGls) => (eMese(p) ? maiuscola(nomeMese(p.chiave)) : p.inCorso ? "Questa settimana" : p.scorsa ? "Settimana scorsa" : "Settimana");
export const diMezzo = (p: PeriodoGls | undefined | null, mezzo: string | null) => (!p ? null : mezzo ? p.mezzi.find((m) => m.gruppo === mezzo)?.n ?? null : p.tutti);
/** I numeri di prima con cui confrontare: per una settimana a metà, gli stessi giorni della settimana prima. */
export const primaDi = (p: PeriodoGls, prima: PeriodoGls | null, mezzo: string | null) => (p.primaStessi ? (mezzo ? p.primaStessi.mezzi.find((m) => m.gruppo === mezzo)?.n ?? null : p.primaStessi.tutti) : diMezzo(prima, mezzo));
export const giorniPrima = (p: PeriodoGls, prima: PeriodoGls | null) => p.primaStessi?.giorni ?? prima?.giorni ?? 0;
export function fraseGls(p: PeriodoGls, prima: PeriodoGls | null, mese: PeriodoGls | null, mezzo: string | null, questa: boolean): Pezzo[] {
  const n = diMezzo(p, mezzo), stessi = !!p.primaStessi, a = primaDi(p, prima, mezzo), b = diMezzo(mese, mezzo), chi = mezzo ? UNO[mezzo].toLowerCase() : "ogni rotta";
  const dove = eMese(p) ? `A ${nomeMese(p.chiave)}` : p.inCorso ? "In questa settimana" : p.scorsa ? "La settimana scorsa" : `Nella settimana ${tra(p.dal, p.al)}`;
  if (!n || n.affidateRotta === null) return [`${dove} non ci sono rotte${mezzo ? ` con ${NOME_MEZZO[mezzo].toLowerCase()}` : ""}.`];
  const c = confronti([{ ora: n.affidateRotta, allora: a?.affidateRotta ?? null, di: eMese(p) ? `di ${prima ? nomeMese(prima.chiave) : ""}` : stessi ? "degli stessi giorni della settimana prima" : "della settimana prima", diUguale: eMese(p) ? "il mese prima" : "la settimana prima" }, ...(mese && mese !== prima ? [{ ora: n.affidateRotta, allora: b?.affidateRotta ?? null, di: `di ${nomeMese(mese.chiave)}`, diUguale: nomeMese(mese.chiave) }] : [])], { d: 1 });
  const s = scarto(n.affidateRotta, a?.affidateRotta ?? null), voto = !questa && s && Math.abs(s.diff) >= 0.05 ? (s.diff > 0 ? "Meglio. " : "Peggio. ") : "";
  return [forte(voto), `${dove} ${chi} ${eMese(p) || !p.inCorso ? "è uscita" : "esce"}`.replace(/(un van|un cassonato|un giro di terzi) è uscita/, "$1 è uscito"), " in media con ", forte(`${num(n.affidateRotta, 1)} spedizioni affidate`), ...(c.length ? [": ", ...c, "."] as Pezzo[] : ["."]),
    " Facciamo ", forte(`${num(n.rotte / p.giorni, 1)} rotte al giorno`), `, ${num(n.affidate / p.giorni)} spedizioni e ${num(n.ritiri / p.giorni)} ritiri al giorno.`, p.inCorso ? ` Sono solo ${p.giorni} ${p.giorni === 1 ? "giorno" : "giorni"}, fino ${alGiorno(p.finoAl)}.` : ""];
}
export function fraseStop(p: PeriodoGls): Pezzo[] {
  const v = p.mezzi.filter((m) => m.gruppo === "CASSONATO" || m.gruppo === "VAN").sort((a) => (a.gruppo === "CASSONATO" ? -1 : 1));
  return v.flatMap((m, i): Pezzo[] => (m.n.stopConsegne === null || m.n.stopRitiri === null ? [] : [i ? " " : "", `${UNO[m.gruppo]} fa `, forte(`${num(m.n.stopConsegne + m.n.stopRitiri, 1)} stop`), `: ${num(m.n.stopConsegne, 1)} per consegnare e ${num(m.n.stopRitiri, 1)} per ritirare.`]));
}
/** Le penali: GLS le scrive una volta al mese nel mandato. Quali di oggi non si può sapere; quanto costano in media sì (`src/domain/gls/penali.ts`). */
export function frasePenali(xs: readonly PenaliMese[], meseOra: string, stima: { alGiorno: number; daArrivare: number } | null = null): Pezzo[] {
  const di = xs.find((x) => x.mese === meseOra), u = xs[xs.length - 1];
  const testa: Pezzo[] = ["Quelle di oggi non le so ancora: GLS le scrive nel mandato, anche due mesi dopo.",
    ...(stima ? [" In media ci costano ", forte(`${num(tondo(stima.alGiorno))} euro al giorno`), ...(stima.daArrivare >= 1 ? [", e ne devono ancora arrivare circa ", forte(`${num(stima.daArrivare)} euro`), "."] : ["."])] as Pezzo[] : [])];
  if (!u) return [...testa, " Negli ultimi mesi non ne trovo."];
  const top = u.motivi.slice(0, 3);
  return [...testa, di ? "" : ` Quelle di ${nomeMese(meseOra)} non sono ancora arrivate.`, ` ${di ? "Questo mese" : `L'ultimo mese è ${nomeMese(u.mese)}`}: `, forte(`${num(u.quante)} penali, ${num(u.euro)} euro`), `. Le più pesanti: ${elenco(top.map((m) => `${/^(NAP|ROD) /.test(m.causale) ? m.causale : m.causale.toLowerCase()} (${num(m.euro)} euro)`))}.`];
}
type Giornata = { dal: string; al: string; consegne: { da: number; fatte: number; perche: { nome: string; quanti: number; daGuardare: boolean }[] } | null; ritiri: { da: number; fatte: number; perche: { nome: string; quanti: number; daGuardare: boolean }[] } | null };
export function fraseGiornata(g: Giornata, nome: string): Pezzo[] {
  const { consegne: c, ritiri: r } = g; if (!c) return ["Di questi giorni non ho la stampa delle consegne."];
  const casa = c.perche.filter((x) => x.nome.startsWith("Nessuno in casa")).reduce((a, x) => a + x.quanti, 0), no = c.da - c.fatte;
  return [`${nome} avevamo `, forte(`${num(c.da)} consegne`), ` e ne abbiamo fatte ${num(c.fatte)}: ne sono rimaste indietro `, forte(num(no)), casa && no ? `, ${num(casa)} perché non c'era nessuno in casa.` : ".", r ? ` Dei ${num(r.da)} ritiri ne abbiamo fatti ${num(r.fatte)}.` : ""];
}
/** Cosa vuol dire una causale di GLS che da sola non si capisce (corso e vademecum delle penali). */
export function spiegaCausale(c: string): string | undefined {
  if (/^NAP/i.test(c)) return "la prova di essere passati per un ritiro non riuscito";
  if (/^ROD/i.test(c)) return "il documento firmato da riportare al mittente";
  if (/^exchange/i.test(c)) return "consegnato senza ritirare il reso";
  if (/esitazione/i.test(c)) return "ritiro chiuso con il codice sbagliato";
  if (/^express 12|^entro le 12/i.test(c)) return "servizio a orario, consegnato tardi";
  return undefined;
}
