/**
 * Le penali di GLS, una per una, con il giorno vero (titolare 26/12/2026: «con i file consegne e ritiri riesci ogni giorno a
 * stimarmi qualcosa?»). Nel mandato una penale ha la data del primo del mese, ma nella nota c'è il numero della spedizione o
 * del ritiro: quel numero si ritrova nelle stampe di ogni giorno («PDX Autista» e «Ritiri del Giorno»), con palmare, ora ed esito.
 *
 * Tre cose misurate su tutto il 2026 (190 numeri nei mandati, 9 su 10 ritrovati):
 *  - **quale** riga verrà multata non si può sapere: tra i ritiri non fatti capita a circa uno su 600. Si può dire solo quanto costano in media;
 *  - consegne in ritardo e documenti arrivano due mesi dopo; ritiri, prove del passaggio e resi nello stesso mese o in quello dopo;
 *  - resa mancata e arretrato del lunedì, le due voci più pesanti, **non si stimano**: con la regola scritta e i nostri dati il conto
 *    dava migliaia di euro in mesi in cui GLS non ha addebitato niente.
 * Puro.
 */
import { meseSpostato } from "@/lib/mesi";
import { MOTIVI_CONSEGNE, MOTIVI_RITIRI } from "./motivi";

export type FamigliaPenale = "orario" | "documento" | "reso" | "nap" | "ritiro" | "altro" | "mese";
export const FAMIGLIE: Record<FamigliaPenale, { nome: string; /** mesi tra il fatto e il mandato, di solito */ ritardo: number }> = {
  orario: { nome: "Consegne a orario fatte tardi", ritardo: 2 }, documento: { nome: "Documento di ritorno non fatto", ritardo: 2 },
  reso: { nome: "Consegnato senza ritirare il reso", ritardo: 0 }, nap: { nome: "Prova del passaggio che manca (NAP)", ritardo: 0 },
  ritiro: { nome: "Ritiri non fatti o chiusi male", ritardo: 0 }, altro: { nome: "Smarrimenti, furti e pratiche", ritardo: 2 },
  mese: { nome: "Resa mancata e arretrato del lunedì", ritardo: 2 },
};
/** Quelle che si stimano: tutte tranne le voci calcolate da GLS sul mese intero. */
export const FAMIGLIE_STIMATE = (Object.keys(FAMIGLIE) as FamigliaPenale[]).filter((f) => f !== "mese");

export function famigliaPenale(causale: string): FamigliaPenale {
  const c = causale.toLowerCase();
  if (/resa|backlog/.test(c)) return "mese";
  if (/\b12\b|saturday/.test(c)) return "orario";
  if (/exchange/.test(c)) return "reso";
  if (/\brod\b/.test(c)) return "documento";
  if (/\bnap\b/.test(c)) return "nap";
  if (/ritiro/.test(c)) return "ritiro";
  return "altro";
}

/** GLS taglia la nota qui: un numero che finisce proprio sull'ultimo carattere può essere a metà. */
export const LUNGHEZZA_NOTA = 50;
/** «sped TC 660429115 e V7 662061918» → «TC 660429115», «V7 662061918». Dieci cifre = ritiro, otto o nove = spedizione; la sigla può essere attaccata. */
export function numeriDaNota(nota: string): { chiave: string; tipo: "CONSEGNA" | "RITIRO" }[] {
  const out: { chiave: string; tipo: "CONSEGNA" | "RITIRO" }[] = [];
  for (const m of nota.matchAll(/(?:^|[^A-Za-z0-9])([A-Za-z][A-Za-z0-9])v?\s*(?:\d\s+)?(\d{8,10})(?!\d)/g)) if (m[2].length === 10 || m.index + m[0].length < LUNGHEZZA_NOTA) out.push({ chiave: `${m[1].toUpperCase()} ${m[2]}`, tipo: m[2].length === 10 ? "RITIRO" : "CONSEGNA" });
  return out;
}

/** Cosa dicono le stampe di un numero: il primo giorno in cui compare e l'ultimo. Mai nomi. */
export type Traccia = {
  chiave: string; tipo: "CONSEGNA" | "RITIRO"; giorno: string; pda: number | null; zona: string | null; fatto: boolean; motivo: string | null; ora: number | null;
  ultimo: string; ultimoFatto: boolean; ultimaOra: number | null; volte: number; /** tutte le righe trovate, se sono salvate */ righe?: readonly Prova[] | null;
};
export type RigaStampa = { chiave: string; giorno: string; /** riga del file, per ritrovarla nell'originale */ riga: number; /** la spedizione nata da un ritiro */ sped: string | null; /** lasciata al GLS Point: conta come consegnata, ma nessuno ha firmato */ point?: boolean; pda: number | null; zona: string | null; fatto: boolean; motivo: string | null; ora: number | null };
export function tracciaDi(chiave: string, tipo: Traccia["tipo"], righe: readonly RigaStampa[]): Traccia | null {
  const r = [...righe].sort((a, b) => a.giorno.localeCompare(b.giorno)), p = r[0], u = r[r.length - 1];
  return p ? { chiave, tipo, giorno: p.giorno, pda: p.pda, zona: p.zona, fatto: p.fatto, motivo: p.motivo, ora: p.ora, ultimo: u.giorno, ultimoFatto: u.fatto, ultimaOra: u.ora, volte: r.length } : null;
}
/** Una riga delle stampe con il file da cui viene: è la prova di una contestazione. Solo numeri, mai nomi. */
export type Prova = Omit<RigaStampa, "chiave"> & { file: string };
export const provaDa = (righe: readonly (RigaStampa & { file: string })[]): Prova[] => [...righe].sort((a, b) => a.giorno.localeCompare(b.giorno) || a.riga - b.riga).map(({ chiave: _c, ...r }) => r);
/** I numeri delle spedizioni si ripetono dopo qualche mese: valgono solo le stampe dei tre mesi prima del mandato e del suo mese. */
export const MESI_INDIETRO = 3;
export function finestra(mandato: string): { dal: string; al: string } { return { dal: `${meseMeno(mandato.slice(0, 7), MESI_INDIETRO)}-01`, al: `${mandato.slice(0, 7)}-31` }; }

const meseMeno = (mese: string, n: number) => meseSpostato(mese, -n);

export type Sanzione = { data: string; causale: string; quantita: number; totale: number; note: string; /** dove sta nel mandato: file e riga */ fileId?: string; rigaFile?: number };
export type Pezzo = { /** AAAA-MM del mandato */ mandato: string; causale: string; famiglia: FamigliaPenale; euro: number; chiave: string | null; traccia: Traccia | null; /** il numero è stato cercato nelle stampe */ cercata: boolean; /** la nota è tagliata: il numero può mancare per quello */ tagliata: boolean; /** il mese in cui è successo: dalle stampe, altrimenti dal ritardo solito */ mese: string; /** la riga del mandato da cui viene */ sanzione: Sanzione };
/**
 * Una riga del mandato può valere due penali («2 × 30 €»): qui ognuna è per conto suo. Le somme restano quelle del mandato. Una riga
 * con il segno più restituisce: non è una penale, e toglie quella con lo stesso numero e la stessa causale (una sola, dello stesso importo).
 */
export function pezzi(sanzioni: readonly Sanzione[], tracce: ReadonlyMap<string, Traccia | null>): Pezzo[] {
  const penali = uno(sanzioni.filter((s) => s.totale <= 0), tracce);
  for (const r of uno(sanzioni.filter((s) => s.totale > 0), tracce)) {
    const i = r.chiave ? penali.findLastIndex((p) => p.chiave === r.chiave && p.mandato <= r.mandato && p.causale.trim().toLowerCase() === r.causale.trim().toLowerCase() && Math.abs(p.euro - r.euro) < 0.005) : -1;
    if (i >= 0) penali.splice(i, 1);
  }
  return penali;
}
function uno(sanzioni: readonly Sanzione[], tracce: ReadonlyMap<string, Traccia | null>): Pezzo[] {
  return sanzioni.flatMap((s) => {
    const n = numeriDaNota(s.note), q = Math.max(1, s.quantita, n.length), famiglia = famigliaPenale(s.causale), mandato = s.data.slice(0, 7), euro = Math.abs(s.totale) / q;
    return Array.from({ length: q }, (_, i): Pezzo => {
      const chiave = n[i]?.chiave ?? null, trovata = chiave ? tracce.get(chiave) ?? null : null, f = finestra(mandato);
      // i numeri si ripetono dopo qualche mese: una stampa fuori dai mesi di questo mandato parla di un'altra spedizione
      const t = trovata && trovata.giorno >= f.dal && trovata.giorno <= f.al ? trovata : null;
      return { mandato, causale: s.causale, famiglia, euro, chiave, traccia: t, cercata: !!chiave && tracce.has(chiave), tagliata: s.note.length >= LUNGHEZZA_NOTA, mese: t ? t.giorno.slice(0, 7) : meseMeno(mandato, FAMIGLIE[famiglia].ritardo), sanzione: s };
    });
  });
}

const it = (g: string) => `${g.slice(8)}/${g.slice(5, 7)}`;
export const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const nomeMotivo = (t: Pick<Traccia, "tipo" | "motivo">) => (t.tipo === "RITIRO" ? MOTIVI_RITIRI : MOTIVI_CONSEGNE).find((m) => m.id === t.motivo)?.nome.toLowerCase();
/** Cosa dicono i file del giorno, in una frase. */
export function cosaDice(p: Pezzo): string {
  const t = p.traccia;
  if (!t) return p.famiglia === "mese" ? "GLS la calcola sul mese intero." : !p.chiave ? (p.tagliata ? "Nel mandato il numero è tagliato: non la posso cercare." : "Nel mandato non leggo il numero: non la posso cercare.") : p.cercata ? "Non la trovo nei file di ogni giorno." : "Non l'ho ancora cercata nei file di ogni giorno.";
  const fatta = t.tipo === "RITIRO" ? "Ritiro fatto" : "Consegnata", no = t.tipo === "RITIRO" ? "Ritiro non fatto" : "Non consegnata";
  const prima = t.fatto ? `${fatta}${t.ora === null ? "" : ` alle ${hh(t.ora)}`}` : `${no}${t.motivo && nomeMotivo(t) ? `: ${nomeMotivo(t)!.replace(/^non consegnata, /, "")}` : ""}`;
  return `${prima}${t.volte > 1 && t.ultimo !== t.giorno ? `; ${t.ultimoFatto ? `${t.tipo === "RITIRO" ? "fatto" : "consegnata"} il ${it(t.ultimo)}` : `${t.tipo === "RITIRO" ? "di nuovo non fatto" : "di nuovo non consegnata"} il ${it(t.ultimo)}`}` : ""}.`;
}

const MEZZOGIORNO = 720;
/** Express 12 (PO.00, SA13): entro 5 minuti niente, fino a 30 minuti 15 €, oltre o non consegnata 30 €. null = l'ora non c'è. */
export function dovutoExpress12(t: Pick<Traccia, "fatto" | "ora">): number | null {
  if (!t.fatto) return 30;
  if (t.ora === null) return null;
  return t.ora <= MEZZOGIORNO + 5 ? 0 : t.ora <= MEZZOGIORNO + 30 ? 15 : 30;
}
export type TipoNonTorna = "ritiroFatto" | "doppia" | "resoMaiConsegnato" | "express12";
/** Una penale che non torna con i nostri file: da guardare prima di contestare, non un errore certo. */
function daGuardare(p: Pezzo): { tipo: TipoNonTorna; perche: string; euro: number } | null {
  const t = p.traccia;
  if (!t) return null;
  if (/express 12/i.test(p.causale)) {
    const d = dovutoExpress12(t);
    if (d === null || d >= p.euro || t.righe?.[0]?.point || (t.fatto && t.tipo !== "CONSEGNA")) return null;
    const min = (t.ora ?? 0) - MEZZOGIORNO;
    return { tipo: "express12", perche: `Consegnata alle ${hh(t.ora!)}, ${min <= 0 ? "in tempo" : `con ${min} minuti di ritardo`}: per la regola di GLS ${d ? `sono ${d} €` : "non si paga"}, ne ha messi ${p.euro}.`, euro: p.euro - d };
  }
  // fatto già al primo passaggio: se è stato fatto solo il giorno dopo la penale può essere giusta
  if (/ritiro non fatto/i.test(p.causale) && t.tipo === "RITIRO" && t.fatto) return { tipo: "ritiroFatto", perche: `Nel file dei ritiri risulta fatto il ${it(t.giorno)}${t.ora === null ? "" : ` alle ${hh(t.ora)}`}.`, euro: p.euro };
  if (p.famiglia === "reso" && t.tipo === "CONSEGNA" && !t.fatto && !t.ultimoFatto && !t.righe?.some((r) => r.fatto)) return { tipo: "resoMaiConsegnato", perche: `Nei file non risulta mai consegnata: ultimo tentativo il ${it(t.ultimo)}.`, euro: p.euro };
  return null;
}
/** L'ultimo giorno per contestare le penali di un mandato. */
export const entroIl = (mandato: string) => new Date(Date.UTC(Number(mandato.slice(0, 4)), Number(mandato.slice(5, 7)), GIORNI_CONTESTAZIONE)).toISOString().slice(0, 10);
/** I mesi di mandato le cui penali si possono ancora contestare, dal più recente: a gennaio c'è anche dicembre. */
export function mandatiInTempo(oggi: string): string[] { return [0, 1, 2, 3].map((n) => meseSpostato(oggi.slice(0, 7), -n)).filter((m) => entroIl(m) >= oggi); }
export type NonTorna = Pezzo & { tipo: TipoNonTorna; perche: string; diff: number; /** ultimo giorno per contestarla (AAAA-MM-GG) */ entro: string };
/** Contratto, art. 16: 30 giorni. Il giorno in cui il mandato arriva non è scritto da nessuna parte: si conta dalla fine del suo mese. */
export const GIORNI_CONTESTAZIONE = 30;
export function nonTornano(xs: readonly Pezzo[]): NonTorna[] {
  const viste = new Set<string>();
  return xs.flatMap((p) => {
    const k = `${p.mandato}|${p.causale.toLowerCase()}|${p.chiave}`, doppia = !!p.chiave && viste.has(k);
    if (p.chiave) viste.add(k);
    const g = doppia ? { tipo: "doppia" as const, perche: "Nel mandato c'è due volte lo stesso numero, per lo stesso motivo.", euro: p.euro } : daGuardare(p);
    return g ? [{ ...p, tipo: g.tipo, perche: g.perche, diff: g.euro, entro: entroIl(p.mandato) }] : [];
  }).sort((a, b) => b.mandato.localeCompare(a.mandato) || b.diff - a.diff);
}

export type MeseStima = { mese: string; giorni: number; /** già scritte nei mandati */ certe: number; quante: number; /** quanto ci si aspetta ancora, in media; 0 = sono già arrivate tutte */ attese: number };
export type StimaPenali = {
  /** euro al giorno lavorato, da lunedì a venerdì */ alGiorno: number; famiglie: { id: FamigliaPenale; nome: string; alGiorno: number; euro: number; quante: number }[];
  mesi: MeseStima[]; daArrivare: number; /** mesi finiti usati per la media */ dal: string; al: string; /** il mese più leggero e il più pesante */ min: number; max: number;
  /** di quanto sbaglia in media un mese, provando ogni mese senza usarlo */ errore: number;
};
/** Sotto questi mesi finiti la media non vuol dire niente (con il ritardo di due mesi servono sei mesi di mandati). */
export const MESI_MINIMI = 4;
/**
 * `giorni` = giorni lavorati da lunedì a venerdì per mese, dai mandati. `ultimoMandato` = l'ultimo mese con delle penali: i
 * mandati di ogni giorno non le hanno, arrivano con quello del mese intero. Una voce si considera arrivata tutta dopo il suo
 * ritardo, e un mese in più per quelle che arrivano subito: ogni tanto slittano. La media usa per tutte gli stessi mesi.
 */
export function stimaPenali(tutti: readonly Pezzo[], giorni: ReadonlyMap<string, number>, ultimoMandato: string): StimaPenali | null {
  const mesi = [...giorni.keys()].sort(), fam = FAMIGLIE_STIMATE, xs = tutti.filter((p) => p.famiglia !== "mese");
  const finita = (f: FamigliaPenale, m: string) => m <= meseMeno(ultimoMandato, Math.max(1, FAMIGLIE[f].ritardo));
  const somma = (f: FamigliaPenale | null, m: string) => xs.reduce((a, p) => a + (p.mese === m && (f === null || p.famiglia === f) ? p.euro : 0), 0);
  const finiti = mesi.filter((m) => fam.every((f) => finita(f, m)));
  if (finiti.length < MESI_MINIMI) return null;
  /* per tutte gli stessi mesi */ const media = (f: FamigliaPenale, senza?: string) => { const ok = finiti.filter((m) => m !== senza), g = ok.reduce((a, m) => a + giorni.get(m)!, 0); return g ? ok.reduce((a, m) => a + somma(f, m), 0) / g : 0; };
  const famiglie = fam.map((f) => { const y = xs.filter((p) => p.famiglia === f); return { id: f, nome: FAMIGLIE[f].nome, alGiorno: media(f), euro: y.reduce((a, p) => a + p.euro, 0), quante: y.length }; }).sort((a, b) => b.alGiorno - a.alGiorno);
  const righe = mesi.map((m): MeseStima => ({ mese: m, giorni: giorni.get(m)!, certe: somma(null, m), quante: xs.filter((p) => p.mese === m).length,
    attese: famiglie.reduce((a, f) => a + (finita(f.id, m) ? 0 : Math.max(0, f.alGiorno * giorni.get(m)! - somma(f.id, m))), 0) }));
  const veri = finiti.map((m) => somma(null, m));
  return {
    alGiorno: famiglie.reduce((a, f) => a + f.alGiorno, 0), famiglie, mesi: righe, daArrivare: righe.reduce((a, r) => a + r.attese, 0), dal: finiti[0], al: finiti[finiti.length - 1], min: Math.min(...veri), max: Math.max(...veri),
    errore: finiti.reduce((a, m, i) => a + Math.abs(fam.reduce((s, f) => s + media(f, m) * giorni.get(m)!, 0) - veri[i]), 0) / finiti.length,
  };
}

/** Una stima non si scrive al centesimo: dieci euro sopra i cento, cinquanta sopra i mille. */
export const tondo = (x: number) => { const p = x < 100 ? 1 : x < 1000 ? 10 : 50; return Math.round(x / p) * p; };
/** Il totale di quello che deve ancora arrivare: la somma dei mesi come si leggono, così torna. */
export const attesoInTutto = (s: Pick<StimaPenali, "mesi">) => s.mesi.reduce((a, m) => a + tondo(m.attese), 0);
