/**
 * Contestare una penale di GLS (titolare 27/12/2026: «ho i dettagli e un testo già scritto proprio come quando contesto le fatture?
 * Da dove scaturisce la penale, dove trovo la prova per reclamare, e come?… un pacchetto da mettere nella mail»).
 * Per ognuna delle penali che non tornano (`nonTornano`): la riga del mandato da cui nasce, le righe delle stampe che la smentiscono,
 * il testo da mandare e, solo per noi, quanto regge e cosa manca. Quello che va a GLS non contiene mai i dubbi e non dice mai più
 * di quello che si vede nei file. Le regole citate sono solo quelle scritte nel corso e nel vademecum delle penali. Puro.
 */
import { meseScritto } from "@/lib/mesi";
import { dovutoExpress12, hh, type NonTorna, type Pezzo, type Prova } from "./penali";
import { MOTIVI_CONSEGNE, MOTIVI_RITIRI } from "./motivi";

export type ProvaScritta = Prova & { nome: string; stampa: string; cosa: string };
/** Una cosa da fare prima di mandarla. «bolla» si chiude con la spunta «ce l'ho». */
export type Manca = { id: "bolla" | "nap" | "esito" | "giorni" | "importo"; testo: string };
export type Contestazione = {
  /** stabile: è la chiave di «Segna gestito» */ id: string; tipo: NonTorna["tipo"]; titolo: string; numero: string; mandato: string; entro: string;
  /** quanto chiediamo indietro */ chiedo: number; /** quanto ha messo GLS */ messa: number;
  origine: { file: string; fileId: string | null; riga: number | null; causale: string; nota: string; quantita: number; totale: number; altraRiga: number | null };
  prove: ProvaScritta[]; /** false = la stampa resta qui: per un doppione bastano le due righe del mandato */ alleghiProve: boolean;
  perche: string; /** la regola su cui ci si appoggia */ regola: string;
  /** solo per noi: non va mai nel testo per GLS */ forza: "forte" | "daCompletare"; manca: Manca[];
  testa: string; chiusura: string; testo: string;
};

const it = (g: string) => `${g.slice(8)}/${g.slice(5, 7)}/${g.slice(0, 4)}`;
export const euroPenale = (x: number) => `${x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" } as unknown as Intl.NumberFormatOptions)} €`;
const STAMPA = { RITIRO: "Stampa Ritiri del Giorno", CONSEGNA: "Stampa PDX Autista" } as const;
const TITOLI: Record<NonTorna["tipo"], string> = { ritiroFatto: "Ritiro multato come non fatto, ma nel file è fatto", doppia: "Lo stesso ritiro multato due volte", resoMaiConsegnato: "Reso multato, ma il pacco non risulta consegnato", express12: "Express 12: multa più alta della regola" };

/** Cosa dice una riga della stampa, senza nomi. */
export function cosaRiga(r: Prova, tipo: "CONSEGNA" | "RITIRO"): string {
  const ora = r.ora === null ? "" : ` alle ${hh(r.ora)}`, m = (tipo === "RITIRO" ? MOTIVI_RITIRI : MOTIVI_CONSEGNE).find((x) => x.id === r.motivo)?.nome.toLowerCase();
  if (r.fatto) return `${tipo === "RITIRO" ? "fatto (esito S)" : r.point ? "lasciata al GLS Point" : "consegnata e firmata"}${ora}${r.sped ? `, spedizione ${r.sped}` : ""}`;
  return `${tipo === "RITIRO" ? "non fatto" : "non consegnata"}${m ? ` (${m.replace(/^non consegnata, /, "")})` : ""}${ora}`;
}
const dove = (r: ProvaScritta) => [r.pda ? `palmare ${r.pda}` : "", r.zona ? `zona ${r.zona}` : ""].filter(Boolean).join(", ");
const citata = (r: ProvaScritta) => `«${r.stampa}» del ${it(r.giorno)} (riga ${r.riga}${dove(r) ? `, ${dove(r)}` : ""})`;
const sabatoDopo = (g: string) => new Date(`${g}T12:00:00Z`).getUTCDay() === 5;
const unita = (x: Pick<Contestazione, "testa" | "perche" | "chiusura">) => `${x.testa}\n${x.perche}\n${x.chiusura}`;

/**
 * `tutti` serve a trovare le altre penali sullo stesso numero. `righe` = le prove salvate per numero, `file` = nome dei file per id
 * (mandati e stampe). Una penale senza la sua prova nelle stampe non ha un testo pronto: chi chiama la deve contare a parte.
 */
export function contestazioni(xs: readonly NonTorna[], tutti: readonly Pezzo[], righe: ReadonlyMap<string, readonly Prova[]>, file: ReadonlyMap<string, string>): Contestazione[] {
  const gia = new Map<string, number>();
  return xs.flatMap((x): Contestazione[] => {
    if (!x.chiave) return [];
    const s = x.sanzione, numero = x.chiave, eRitiro = /\d{10}$/.test(numero), tipo = eRitiro ? "RITIRO" as const : "CONSEGNA" as const, doppia = x.tipo === "doppia";
    const base = `${x.mandato}|${x.tipo}|${x.causale.trim().toLowerCase()}|${numero}`, volta = (gia.get(base) ?? 0) + 1; gia.set(base, volta);
    const prove = (righe.get(numero) ?? []).map((r): ProvaScritta => ({ ...r, nome: file.get(r.file) ?? "", stampa: STAMPA[tipo], cosa: cosaRiga(r, tipo) }));
    if (!prove.length && !doppia) return [];
    const uguali = tutti.filter((p) => p.chiave === numero && p.mandato === x.mandato && p.sanzione !== s), prima = uguali.find((p) => p.causale.toLowerCase() === x.causale.toLowerCase());
    const nap = eRitiro ? uguali.find((p) => p.famiglia === "nap") : undefined;
    const mandato = s.fileId ? file.get(s.fileId) ?? "" : "", rigaMandato = [mandato ? `file ${mandato}` : "", s.rigaFile ? `riga ${s.rigaFile}` : ""].filter(Boolean).join(", ");
    const divisa = s.quantita > 1 ? ` (${s.quantita} × ${euroPenale(x.euro)} sulla stessa riga: qui parliamo solo ${eRitiro ? "del ritiro" : "della spedizione"} ${numero})` : "";
    const testa = `Mandato di ${meseScritto(x.mandato)}${rigaMandato ? ` (${rigaMandato})` : ""}: «${s.causale.trim()}», ${euroPenale(x.euro)}, nota «${s.note.trim()}»${divisa}.`;
    const p0 = prove[0], ultima = prove[prove.length - 1], manca: Manca[] = [];
    let perche = "", regola = "", chiusura = `Chiediamo lo storno di ${euroPenale(x.diff)}.`;
    if (x.tipo === "ritiroFatto") {
      perche = `Nella vostra ${citata(p0)} lo stesso ritiro risulta fatto: esito S${p0.ora === null ? "" : ` alle ${hh(p0.ora)}`}.${p0.sped ? ` Accanto al ritiro la vostra stampa porta la spedizione ${p0.sped}: vi chiediamo di controllarne le letture in sede.` : ""} La penale è per un ritiro non gestito: questo è stato gestito.`;
      regola = "PO.00, OS07: i 100 € sono per il ritiro non gestito.";
      if (nap) {
        // vale solo se manca la firma: gli altri NAP (non pubblicato, incongruente) dicono che manca la prova del passaggio, e lì si tace
        if (/senza firma/i.test(nap.causale)) perche += ` Per lo stesso ritiro avete messo anche «${nap.causale.trim()}»${nap.sanzione.rigaFile ? ` (riga ${nap.sanzione.rigaFile})` : ""}. Le due penali si escludono: se manca solo una firma, il ritiro è stato gestito.`;
        manca.push({ id: "nap", testo: `Chiedi all'autista com'è andata. Per lo stesso ritiro GLS ha messo anche «${nap.causale.trim()}» (${euroPenale(nap.euro)}), che si dà quando si è passati e non c'era niente da ritirare. Il file invece dice fatto.` });
      }
      if (!p0.sped) manca.push({ id: "bolla", testo: "Cerca la bolla del ritiro firmata, o fatti scrivere due righe dal cliente. Senza, GLS può rispondere che sul palmare è stato chiuso per sbaglio." });
    } else if (doppia) {
      const r = [prima?.sanzione.rigaFile, s.rigaFile].filter((n): n is number => !!n).sort((a, b) => a - b), pari = !prima || Math.abs(prima.euro - x.euro) < 0.005;
      perche = `${r.length === 2 ? `Le righe ${r[0]} e ${r[1]} dello stesso mandato hanno` : prima ? "Due righe dello stesso mandato hanno" : "La stessa riga del mandato ha due volte"} ${prima ? "la stessa causale e lo stesso numero" : "lo stesso numero"}${pari ? ", con lo stesso importo" : ""}. ${eRitiro ? "Il ritiro" : "La spedizione"} è ${eRitiro ? "uno solo" : "una sola"}: la penale va messa una volta.`;
      regola = "Stessa causale e stesso numero nello stesso mandato: è un doppione.";
      if (!pari) manca.push({ id: "importo", testo: `Le due righe hanno importi diversi (${euroPenale(prima!.euro)} e ${euroPenale(x.euro)}): guarda se sono davvero la stessa penale.` });
      if (prove.length > 1) manca.push({ id: "giorni", testo: `${eRitiro ? "Il ritiro" : "La spedizione"} compare in ${prove.length} righe delle stampe: guarda se le due penali sono per due giorni diversi.` });
      if (!prove.length) manca.push({ id: "giorni", testo: "Nelle stampe non trovo questo numero: guarda se le due penali sono per due giorni diversi." });
    } else if (x.tipo === "resoMaiConsegnato") {
      perche = `Nelle stampe che abbiamo la spedizione non risulta consegnata: ${prove.map(citata).join("; ")}. Il reso si ritira alla consegna: se non è stata consegnata, non c'era un reso da ritirare. Vi chiediamo di dirci se e quando è stata consegnata.`;
      chiusura = `Se non è stata consegnata, chiediamo lo storno di ${euroPenale(x.diff)}.`;
      regola = "PO.00, OS07: per un cambio (Exchange) la penale c'è se è stato consegnato senza ritirare il reso.";
      manca.push({ id: "esito", testo: `Chiedi a GLS com'è finita la spedizione: dopo il ${it(ultima.giorno)} nei nostri file non c'è più.${sabatoDopo(ultima.giorno) ? " Il giorno dopo era sabato, e di sabato quelle stampe di solito non arrivano: può essere stata consegnata allora." : ""}` });
    } else {
      const min = (p0.ora ?? 0) - 720, giusta = dovutoExpress12(p0) ?? 0;
      perche = `Nella vostra ${citata(p0)} la spedizione risulta consegnata e firmata alle ${hh(p0.ora ?? 0)}, ${min <= 0 ? "in tempo" : `${min} minuti dopo le 12`}. La vostra procedura PO.00 (SA13) prevede ${min <= 5 ? "di non far pagare i primi 5 minuti" : "15 € da 6 a 30 minuti di ritardo, e 30 € solo oltre"}. ${giusta ? `Il giusto è ${euroPenale(giusta)}` : "Non è dovuto niente"}.`;
      regola = "PO.00, SA13: Express 12 entro 5 minuti niente, da 6 a 30 minuti 15 €, oltre 30 €.";
    }
    const y = { testa, perche, chiusura };
    return [{
      id: volta > 1 ? `${base}|${volta}` : base, tipo: x.tipo, titolo: doppia && !eRitiro ? "Lo stesso pacco multato due volte" : TITOLI[x.tipo], numero, mandato: x.mandato, entro: x.entro, chiedo: x.diff, messa: x.euro,
      origine: { file: mandato, fileId: s.fileId ?? null, riga: s.rigaFile ?? null, causale: s.causale.trim(), nota: s.note.trim(), quantita: s.quantita, totale: Math.abs(s.totale), altraRiga: prima?.sanzione.rigaFile ?? null },
      prove, alleghiProve: !doppia, regola, forza: manca.length ? "daCompletare" : "forte", manca, ...y, testo: unita(y),
    }];
  });
}
/** Il titolare ha trovato la bolla firmata (o la conferma del cliente): il testo lo dice e il riquadro si chiude. */
export function conBolla(x: Contestazione): Contestazione {
  if (!x.manca.some((m) => m.id === "bolla")) return x;
  const manca = x.manca.filter((m) => m.id !== "bolla"), y = { ...x, perche: `${x.perche} Alleghiamo la conferma scritta del ritiro.` };
  return { ...y, manca, forza: manca.length ? "daCompletare" : "forte", testo: unita(y) };
}

export type Lettera = { oggetto: string; paragrafi: string[] };
const somma = (xs: readonly Contestazione[]) => xs.reduce((a, x) => a + x.chiedo, 0);
/** «mandati di marzo, aprile e agosto 2026»: l'anno una volta sola. */
function mandatiDi(xs: readonly Contestazione[]): string {
  const m = [...new Set(xs.map((x) => x.mandato))].sort(), nomi = m.map((k, i) => (m[i + 1]?.slice(0, 4) === k.slice(0, 4) ? meseScritto(k).split(" ")[0] : meseScritto(k)));
  return m.length > 1 ? `mandati di ${nomi.slice(0, -1).join(", ")} e ${nomi[nomi.length - 1]}` : `mandato di ${nomi[0]}`;
}
export const CONTRATTO = "contratto di appalto PUD Bologna del 1/1/2026";
/**
 * La lettera per GLS: prima le penali ancora nei 30 giorni (contestazione, art. 16), poi le più vecchie (richiesta di verifica: il
 * contratto dà gli importi per accettati, quindi si chiede, non si pretende). L'art. 9 (paghiamo solo quello che è colpa nostra) si
 * cita solo se tutte le penali contestate sono per cose che i file danno per fatte: per una multa troppo alta sarebbe falso.
 */
export function lettera(xs: readonly Contestazione[], oggi: string, societa: string): Lettera {
  const si = xs.filter((x) => x.entro >= oggi), no = xs.filter((x) => x.entro < oggi), p: string[] = [];
  let n = 0;
  const blocco = (y: readonly Contestazione[]) => { for (const x of y) p.push(`${++n}. ${x.testo}`); };
  const queste = (y: readonly unknown[]) => (y.length === 1 ? "questa penale" : `queste ${y.length} penali`);
  p.push("Spett.le GLS, filiale E3 di Castel Maggiore,");
  if (si.length) {
    p.push(si.every((x) => x.tipo === "express12") ? `${societa} contesta l'importo di ${queste(si)}, ai sensi dell'art. 16 del ${CONTRATTO}. È più alto di quello previsto dalla vostra procedura PO.00.`
      : `${societa} contesta ${queste(si)}, ai sensi dell'art. 16 del ${CONTRATTO}.${si.every((x) => x.tipo === "ritiroFatto") ? " Si rimborsano solo le violazioni direttamente imputabili a noi (art. 9), e qui i vostri file dicono che il lavoro è stato fatto." : " Il motivo è scritto sotto ognuna."}`);
    blocco(si);
  }
  if (no.length) {
    p.push(si.length ? `Vi chiediamo poi di verificare anche ${queste(no)}, di mandati precedenti.` : `${societa} vi chiede di verificare ${queste(no)}, ${mandatiDi(no).startsWith("mandati") ? "dei" : "del"} ${mandatiDi(no)} (${CONTRATTO}).`);
    blocco(no);
  }
  p.push(`In tutto sono ${euroPenale(somma(xs))}${si.length && no.length ? `: ${euroPenale(somma(si))} contestati e ${euroPenale(somma(no))} da verificare` : ""}.`);
  p.push(`Alleghiamo il riepilogo in Excel e le righe dei file. Abbiamo coperto i dati dei clienti: nelle vostre stampe le ritrovate con il giorno e il numero della spedizione o del ritiro.`);
  p.push("Vi chiediamo lo storno nel prossimo mandato e una risposta scritta. Se vi serve una richiesta su ServiceNow, vi chiediamo di aprirla voi.");
  const verifica = `richiesta di verifica penali, ${mandatiDi(no.length ? no : xs)}`;
  return { oggetto: si.length ? `Contestazione penali GLS E3 (art. 16), ${mandatiDi(si)}${no.length ? `, e ${verifica}` : ""}` : `GLS E3, ${verifica}`, paragrafi: p };
}
/** La stessa lettera come testo della PEC. */
export const testoMail = (l: Lettera, societa: string) => `${l.paragrafi.join("\n\n")}\n\nCordiali saluti\n${societa}`;

export function inTempo(xs: readonly Contestazione[], oggi: string): { si: Contestazione[]; no: Contestazione[]; entro: string | null } {
  const si = xs.filter((x) => x.entro >= oggi);
  return { si, no: xs.filter((x) => x.entro < oggi), entro: si.map((x) => x.entro).sort()[0] ?? null };
}
