/**
 * Il controllo di ogni mattina di GLS (titolare 27/12/2026: «mi serve un processo standard per il quale ogni giorno ho sotto
 * controllo la resa, le penali e le motivazioni»). Regole pure: quali righe delle stampe restano aperte, cosa va chiuso prima che
 * diventi una penale, quanto manca alla resa del contratto, quando la giornata si può chiudere.
 *
 * Cosa non si vede nelle stampe di GLS, e quindi si chiede a voce: quali spedizioni sono Exchange, Express 12, «entro le 12» o con
 * il documento di ritorno. È provato sulle penali del 2026: quelle righe nel file risultano quasi tutte «consegnata».
 */
import { MOTIVI_CONSEGNE, MOTIVI_RITIRI } from "@/domain/gls/motivi";
import { addGiorni } from "@/lib/costo-pacco/periods";

/** Dal primo giorno in cui il controllo si fa: prima le giornate si possono guardare, ma non risultano da fare. */
export const INIZIO_MATTINA = "2026-12-28";
/** Contratto PUD Bologna, art. 3.4 e allegato B bis: il malus vale dal 1/10/2026. */
export const RESA_CONTRATTO = 0.95, RESA_MALUS = 0.92, MESE_MALUS = "2026-10";

/** Una consegna o un ritiro non riuscito di un giorno, com'è nella stampa. Mai nomi né indirizzi. */
export type RigaAperta = {
  data: string; genere: "CONSEGNA" | "RITIRO"; /** riga del file, da 1 */ riga: number; /** sigla e numero, com'è scritto nelle penali */ chiave: string;
  pda: number | null; zona: string | null; motivo: string; /** l'esito vuole la giacenza e nella stampa il numero non c'è */ giacenza: boolean; ora: number | null;
  /** la prima stampa dopo in cui si rivede; null = non si è ancora rivista */ rivista: string | null; rivistaFatto: boolean | null;
  /** la prima stampa dopo in cui è consegnata o fatta: può essere più tardi di `rivista` */ riuscitaIl?: string | null; /** la prima stampa dopo in cui la giacenza è aperta */ giacenzaIl?: string | null;
};

/** Consegne che non devono ripartire il giorno dopo: aspettano il cliente, o le ha un altro. */
const NON_RIPARTONO: ReadonlySet<string> = new Set(["fermo", "concordata", "ferie", "backup"]);
/** Da spiegare: nessun esito, nessun motivo, o «problemi in distribuzione», che per GLS vale solo con il ticket. */
export const SENZA_MOTIVO: ReadonlySet<string> = new Set(["senzaMotivo", "senzaEsito", "distribuzione"]);

export type IdGruppo = "giacenze" | "consegne" | "ritiri" | "nap" | "ferme" | "tempo";
export type Gruppo = { id: IdGruppo; titolo: string; /** cosa fare, con il verbo davanti */ fai: string; /** la stessa cosa, detta alla sede nel messaggio */ chiedi: string; /** quanto può costare se GLS la contesta */ costa: string; /** la spunta, quando è fatto */ fatto: string };
/** In fila per quanto poco tempo resta. Gli importi vengono da PO.00 Rev. 65 e dal contratto (vademecum «Penali GLS»). */
export const GRUPPI_MATTINA: readonly Gruppo[] = [
  { id: "ritiri", titolo: "Ritiri da chiarire", fai: "Non hanno un esito, un motivo, o dicono «problemi in distribuzione». Fatti dire cosa è successo e fai mettere l'esito giusto.", chiedi: "Cosa è successo? Mettete l'esito giusto.", costa: "15 € l'uno; se il ritiro è stato dimenticato 100 €, più 25,82 € del contratto", fatto: "Esiti messi a posto" },
  { id: "giacenze", titolo: "Giacenze da aprire", fai: "Fai aprire la giacenza: nella stampa il numero non c'è.", chiedi: "Aprite la giacenza oggi: nella stampa il numero non c'è.", costa: "25 € l'una", fatto: "Giacenze aperte" },
  { id: "consegne", titolo: "Consegne non riuscite da spiegare", fai: "Il motivo manca, o dice solo «problemi in distribuzione». Fattelo dire dagli autisti.", chiedi: "Chiedete il motivo agli autisti e scrivetemelo.", costa: "2,58 € l'una senza motivo, 25 € al giorno se manca proprio l'esito", fatto: "Motivi chiesti" },
  { id: "ferme", titolo: "Spedizioni uscite una volta e ferme da tre giorni", fai: "Falle cercare in deposito e fare uscire oggi.", chiedi: "Cercatele e fatele uscire oggi.", costa: "5 € al terzo giorno, poi altri 2,50 €, oltre la tolleranza del mese", fatto: "Cercate e fatte uscire" },
  { id: "nap", titolo: "Ritiri a vuoto: serve il foglio firmato", fai: "Controlla che per ognuno ci sia il foglio firmato dal cliente (NAP).", chiedi: "C'è il foglio firmato dal cliente (NAP) per ognuno? Con il preavviso telefonico non serve.", costa: "25 € l'uno se il foglio manca", fatto: "Fogli controllati" },
  { id: "tempo", titolo: "Servizi con un orario o un documento", fai: "Chiedi quanti non sono riusciti: nei file di GLS non si vedono.", chiedi: "Quanti non sono riusciti quel giorno? Mandatemi i numeri e il perché.", costa: "da 15 a 250 € l'uno", fatto: "Chiesto alla sede" },
];

/** Dopo quante stampe una spedizione non ripartita è «ferma»: sono i tre giorni oltre i quali GLS chiede i soldi. */
export const STAMPE_FERMA = 3;
/** Il giorno di cui guardare le spedizioni ferme: tre stampe prima (due per quelle che ci stanno arrivando). `stampe` = i giorni con la stampa delle consegne. */
export function giornoFerme(giorno: string, stampe: readonly string[], quante = STAMPE_FERMA): string | null {
  const prima = [...new Set(stampe)].filter((d) => d < giorno).sort().reverse();
  const d = prima[quante - 1];
  // con un buco nelle stampe tre stampe non sono tre giorni: meglio niente che una lista sbagliata
  return d && d >= addGiorni(giorno, -8) ? d : null;
}

/** Le righe da chiudere di un giorno, gruppo per gruppo. `righe` = quelle del giorno; `vecchie` = quelle di `giornoFerme`. */
export function daChiudere(giorno: string, righe: readonly RigaAperta[], vecchie: readonly RigaAperta[]): Record<Exclude<IdGruppo, "tempo">, RigaAperta[]> {
  const del = righe.filter((r) => r.data === giorno), c = del.filter((r) => r.genere === "CONSEGNA"), t = del.filter((r) => r.genere === "RITIRO");
  const inFila = (xs: RigaAperta[]) => [...xs].sort((a, b) => (a.pda ?? 0) - (b.pda ?? 0) || (a.zona ?? "").localeCompare(b.zona ?? "") || a.riga - b.riga);
  return {
    ritiri: inFila(t.filter((r) => SENZA_MOTIVO.has(r.motivo))), nap: inFila(t.filter((r) => !SENZA_MOTIVO.has(r.motivo))),
    giacenze: inFila(c.filter((r) => r.giacenza)), consegne: inFila(c.filter((r) => SENZA_MOTIVO.has(r.motivo))),
    ferme: inFila(ferme(giorno, vecchie)),
  };
}
/** Dovevano ripartire e fino a quel giorno non si sono più viste. Chi doveva aprire la giacenza sta già nel suo gruppo, il giorno giusto. */
export const ferme = (giorno: string, vecchie: readonly RigaAperta[]) => vecchie.filter((r) => r.genere === "CONSEGNA" && !r.giacenza && !NON_RIPARTONO.has(r.motivo) && (r.rivista === null || r.rivista > giorno));
/**
 * Una riga che una stampa dopo ha già risolto non si chiede più: consegnata o fatta davvero, la giacenza che ora c'è, o per le ferme
 * almeno ripartita. Ricomparire e non riuscire di nuovo non risolve niente. Il foglio firmato di un ritiro a vuoto serve lo stesso.
 */
export const riuscita = (r: Pick<RigaAperta, "rivistaFatto" | "riuscitaIl">) => r.rivistaFatto === true || !!r.riuscitaIl;
export const risolta = (r: Pick<RigaAperta, "genere" | "motivo" | "rivista" | "rivistaFatto" | "riuscitaIl" | "giacenzaIl">, id: keyof Gruppi) => (id === "nap" ? false : id === "ferme" ? r.rivista !== null : riuscita(r) || (id === "giacenze" && !!r.giacenzaIl));
/** Una zona ha ritiri che danno una riga da chiudere? Se sì, le righe di quella stampa devono esserci. Una stampa letta prima che il sito tenesse i motivi non ne ha: contano i non fatti. */
export const chiedonoRitiro = (z: { ritiri: number; fatti: number; motivi: unknown }) => (z.motivi ? ["niente", "assente", "pronto", "senzaEsito", "senzaMotivo", "distribuzione"].some((k) => (z.motivi as Record<string, number>)[k]) : z.ritiri > z.fatti);
/** Le righe vengono proprio dalla stampa che vale adesso? Senza nessuna riga è vero solo se la stampa dice che non ce ne sono (`attese`). */
export const righeLette = (righe: readonly { fileId: string }[], file: string | null, attese: boolean) => (righe.length ? righe.every((r) => r.fileId === file) : !attese);
/** Una riga che finisce in un gruppo da chiudere: serve a sapere se una stampa nuova rimette in discussione una giornata chiusa. */
export const chiedeQualcosa = (r: Pick<RigaAperta, "genere" | "motivo" | "giacenza">) => r.genere === "RITIRO" || r.giacenza || SENZA_MOTIVO.has(r.motivo);
export type Gruppi = Record<Exclude<IdGruppo, "tempo">, readonly RigaAperta[] | null>;
/** Solo le righe che restano da chiudere adesso; null = la stampa non c'è o non si legge. */
export const ancoraAperte = (g: Gruppi): Gruppi => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v && v.filter((r) => !risolta(r, k as keyof Gruppi))])) as Gruppi;
const NOMI = new Map([...MOTIVI_CONSEGNE.map((m) => [`CONSEGNA|${m.id}`, m.nome] as const), ...MOTIVI_RITIRI.map((m) => [`RITIRO|${m.id}`, m.nome] as const)]);
export const nomeMotivo = (r: Pick<RigaAperta, "genere" | "motivo">) => NOMI.get(`${r.genere}|${r.motivo}`) ?? "Altri motivi";

// ------------------------------------------------------------------------------------------------ RESA
/**
 * La resa come la guarda il contratto conta anche la merce rimasta in deposito (il 9002 del report): consegnati ÷ (affidati +
 * rimasti). È una stima nostra, vicina a quella di GLS (novembre 2026: 83% contro circa 85%). null = manca il report di quel giorno.
 * `giorni` = quanti giorni hanno tutti e due i numeri: il mese si somma solo su quelli.
 */
export type ConDeposito = { resa: number; giorni: number; su: number; consegnate: number; totale: number };
export function conDeposito(xs: readonly { affidate: number; consegnate: number; deposito: number | null }[]): ConDeposito | null {
  const b = xs.filter((x) => x.deposito !== null), consegnate = b.reduce((a, x) => a + x.consegnate, 0), totale = b.reduce((a, x) => a + x.affidate + x.deposito!, 0);
  return totale ? { resa: consegnate / totale, giorni: b.length, su: xs.length, consegnate, totale } : null;
}
/** Quante consegne in più servivano per arrivare a una resa. Zero = ci si è arrivati. */
export const mancanti = (affidate: number, consegnate: number, resa: number) => Math.max(0, Math.ceil(affidate * resa - 1e-9) - consegnate);

export type Palmare = { pda: number; esiti: number; consegnate: number; resa: number; /** la sua resa nelle stampe prima, somma ÷ somma */ solita: number | null; /** consegne in meno di quante ne avrebbe fatte andando come al solito */ perse: number };
/** Sotto questi numeri un palmare non si giudica: con dieci pacchi una porta chiusa sono dieci punti. */
export const MIN_ESITI = 20, MIN_STAMPE = 5, PUNTI_SOTTO = 0.1;
/** I palmari andati molto peggio del loro solito, da chi ha perso più consegne. `prima` = gli stessi palmari nelle stampe precedenti. */
export function palmariSotto(oggi: readonly { pda: number; esiti: number; consegnate: number }[], prima: readonly { pda: number; esiti: number; consegnate: number }[]): Palmare[] {
  const s = new Map<number, { g: number; e: number; c: number }>();
  for (const p of prima) { const x = s.get(p.pda) ?? { g: 0, e: 0, c: 0 }; x.g++; x.e += p.esiti; x.c += p.consegnate; s.set(p.pda, x); }
  return oggi.filter((p) => p.esiti >= MIN_ESITI).map((p) => {
    const x = s.get(p.pda), solita = x && x.g >= MIN_STAMPE && x.e ? x.c / x.e : null, resa = p.consegnate / p.esiti;
    return { ...p, resa, solita, perse: solita === null ? 0 : Math.max(0, Math.round(solita * p.esiti - p.consegnate)) };
  }).filter((p) => p.solita !== null && p.solita - p.resa >= PUNTI_SOTTO - 1e-9).sort((a, b) => b.perse - a.perse || a.pda - b.pda);
}

/** Un numero del giorno contro il suo solito: `diverso` quando si scosta di oltre il 15% e di almeno tre (un malato in più non è una notizia). */
export type Confronto = { valore: number; solito: number | null; diverso: "su" | "giu" | null };
export type Voce = { nome: string; c: Confronto };
export const QUOTA_DIVERSO = 0.15, MIN_DIVERSO = 3;
export function controSolito(valore: number | null | undefined, prima: readonly (number | null | undefined)[]): Confronto | null {
  if (valore == null) return null;
  const xs = prima.filter((x): x is number => x != null).sort((a, b) => a - b), m = xs.length;
  if (m < MIN_STAMPE) return { valore, solito: null, diverso: null };
  const solito = m % 2 ? xs[(m - 1) / 2] : (xs[m / 2 - 1] + xs[m / 2]) / 2;
  const grande = Math.abs(valore - solito) >= MIN_DIVERSO;
  return { valore, solito, diverso: !grande ? null : valore > solito * (1 + QUOTA_DIVERSO) ? "su" : valore < solito * (1 - QUOTA_DIVERSO) ? "giu" : null };
}

// ------------------------------------------------------------------------------------------------ PERCHÉ
export type Causa = { id: string; nome: string; /** per GLS conta solo con il ticket ServiceNow aperto lo stesso giorno */ ticket?: true };
export const CAUSE: readonly Causa[] = [
  { id: "linea", nome: "Merce arrivata tardi", ticket: true }, { id: "sistema", nome: "Palmari o programmi GLS fermi", ticket: true }, { id: "strade", nome: "Meteo, strade chiuse o sciopero", ticket: true },
  { id: "autisti", nome: "Mancavano autisti" }, { id: "furgoni", nome: "Furgoni fermi" }, { id: "volumi", nome: "Più pacchi del previsto" }, { id: "nuovi", nome: "Autisti nuovi o cambio di zona" },
  { id: "deposito", nome: "Merce rimasta in deposito" }, { id: "clienti", nome: "Clienti assenti o indirizzi sbagliati" }, { id: "altro", nome: "Altro" },
];
const CAUSA = new Map(CAUSE.map((c) => [c.id, c]));
export const nomeCausa = (id: string) => CAUSA.get(id)?.nome ?? "Altro";
export const vuoleTicket = (cause: readonly string[]) => cause.some((c) => CAUSA.get(c)?.ticket);

/** Quello che una persona scrive di una giornata. `fatti` = i gruppi spuntati, con chi e quando. */
export type Giornata = {
  data: string; cause: string[]; nota: string; azione: string; ticket: string; /** detto apposta: il ticket non è stato aperto */ senzaTicket: boolean;
  /** servizi con un orario o un documento non riusciti, contati dalla sede; null = non ancora chiesto */ tempo: number | null; /** cosa ha risposto la sede */ risposta: string;
  /** `quante` = le righe aperte quando è stata messa la spunta, `file` = la stampa da cui venivano: con altre righe la spunta non vale più */
  fatti: Partial<Record<IdGruppo, { da: string; il: string; quante?: number; file?: string | null }>>; chiusaDa: string | null; chiusaIl: string | null;
  /** i numeri quando è stata chiusa: se un file nuovo li cambia, si dice. `riaperta` = l'ha riaperta il sito, perché è arrivata una stampa con altre righe */ foto: { affidate: number | null; consegnate: number | null; riaperta?: string } | null;
};
export const giornataVuota = (data: string): Giornata => ({ data, cause: [], nota: "", azione: "", ticket: "", senzaTicket: false, tempo: null, risposta: "", fatti: {}, chiusaDa: null, chiusaIl: null, foto: null });

export type Situazione = {
  data: string; /** i file che servono e non ci sono (nomi) */ mancano: readonly string[]; affidate: number | null; consegnate: number | null;
  /** merce rimasta in deposito, dal report; null = non scritta */ deposito?: number | null; /** quale stampa vale per quel giorno */ stampe?: Partial<Record<RigaAperta["genere"], string | null>>;
  /** righe aperte per gruppo; null = la stampa di quel giorno non c'è e nessuno l'aspetta (il sabato) */ aperte: Record<Exclude<IdGruppo, "tempo">, number | null>;
  /** segnato a mano «non c'è»: la resa non si saprà mai, ma la giornata si può chiudere */ senzaMandato?: boolean;
  /** una stampa c'è, ma le sue righe non si leggono: non è «niente da chiudere» */ nonLette?: boolean;
};
export type Manca = { passo: 1 | 2 | 3; /** il punto della pagina dove si fa */ a: string; testo: string };
const genereDi = (id: IdGruppo): RigaAperta["genere"] => (id === "ritiri" || id === "nap" ? "RITIRO" : "CONSEGNA");
/** La spunta di un gruppo vale solo per le righe che c'erano: con un'altra stampa o con più righe si ricontrolla. */
export function spuntato(s: Pick<Situazione, "aperte" | "stampe">, g: Pick<Giornata, "fatti">, id: Exclude<IdGruppo, "tempo">): boolean {
  const f = g.fatti[id]; if (!f) return false;
  return (f.quante === undefined || (s.aperte[id] ?? 0) <= f.quante) && (f.file === undefined || s.stampe === undefined || f.file === (s.stampe[genereDi(id)] ?? null));
}
export const stampaDi = (s: Pick<Situazione, "stampe">, id: IdGruppo): string | null => s.stampe?.[genereDi(id)] ?? null;
/** La resa più severa che si sa: con il deposito se c'è il report, altrimenti quella dei pacchi usciti. */
export function resaSevera(s: Pick<Situazione, "affidate" | "consegnate" | "deposito">): number | null {
  if (s.affidate === null) return null;
  const t = s.affidate + (s.deposito ?? 0); return t ? (s.consegnate ?? 0) / t : null;
}
/** Cosa manca per chiudere la giornata, nell'ordine dei passi. Vuoto = si può chiudere. */
export function cosaManca(s: Situazione, g: Giornata): Manca[] {
  const o: Manca[] = [], file = (testo: string) => ({ passo: 1 as const, a: "passo-1", testo }), perche = (testo: string) => ({ passo: 3 as const, a: "causa", testo });
  if (s.mancano.length) o.push(file(`Carica i file che mancano: ${s.mancano.join(", ")}`));
  if (s.affidate === null && !s.senzaMandato) return o.length ? o : [file("Carica il mandato: senza, la resa non si può dire")];
  if (s.nonLette) o.push(file("Rileggi la stampa: le sue righe non si vedono"));
  for (const x of GRUPPI_MATTINA) {
    const qui = (testo: string) => o.push({ passo: 2, a: `g-${x.id}`, testo });
    if (x.id === "tempo") {
      if (g.tempo === null) qui("Scrivi quanti servizi con un orario non sono riusciti, anche zero");
      else if (g.tempo > 0 && !g.risposta.trim()) qui("Scrivi cosa ha risposto la sede sui servizi non riusciti");
    } else if ((s.aperte[x.id] ?? 0) > 0 && !spuntato(s, g, x.id)) qui(`${x.titolo}: ${s.aperte[x.id]}`);
  }
  const resa = resaSevera(s);
  if (resa !== null && resa < RESA_CONTRATTO && !g.cause.length) o.push(perche("Scegli almeno una causa: la resa è sotto il 95%"));
  if (g.cause.includes("altro") && !g.nota.trim()) o.push(perche("Hai scelto «Altro»: scrivi cosa è successo"));
  if (vuoleTicket(g.cause) && !g.ticket.trim() && !g.senzaTicket) o.push(perche("Scrivi il numero del ticket, o segna che non è stato aperto"));
  return o;
}
/** La prima cosa da fare: finché nessuno ha sentito la sede è il messaggio, non una spunta. */
export function primaCosa(m: readonly Manca[], g: Pick<Giornata, "fatti" | "risposta" | "tempo">): Manca | null {
  const p = m[0] ?? null;
  return p?.passo === 2 && !Object.keys(g.fatti).length && !g.risposta && g.tempo === null ? { passo: 2, a: "passo-2", testo: "Manda il messaggio alla sede" } : p;
}

export type StatoGiorno = "chiusa" | "pronta" | "file" | "prima";
export const statoGiorno = (data: string, mancano: readonly string[], chiusa: boolean): StatoGiorno => (chiusa ? "chiusa" : mancano.length ? "file" : data < INIZIO_MATTINA ? "prima" : "pronta");

// ------------------------------------------------------------------------------------------------ MESSAGGIO
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"], MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const giornoScritto = (d: string) => `${GIORNI[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${Number(d.slice(8))} ${MESI[Number(d.slice(5, 7)) - 1]}`;
/** Oltre queste righe per gruppo un messaggio non si legge più: restano i conteggi per palmare o zona, e si dice. */
export const MAX_RIGHE_MESSAGGIO = 150, MAX_POSTI = 30;
const dove = (r: RigaAperta) => (r.genere === "CONSEGNA" ? `palmare ${r.pda ?? "?"}` : r.zona ? `zona ${r.zona}` : "zona non scritta");
export function perPosto(righe: readonly RigaAperta[]): { posto: string; righe: RigaAperta[] }[] {
  const m = new Map<string, RigaAperta[]>(); for (const r of righe) m.set(dove(r), [...(m.get(dove(r)) ?? []), r]);
  return [...m].map(([posto, xs]) => ({ posto, righe: xs })).sort((a, b) => b.righe.length - a.righe.length || a.posto.localeCompare(b.posto));
}
export type PerMessaggio = { giorno: string; gruppi: Gruppi; s: Pick<Situazione, "aperte" | "stampe" | "affidate" | "consegnate">; g: Pick<Giornata, "fatti" | "tempo">; palmari: readonly Pick<Palmare, "pda" | "esiti" | "consegnate">[] | null; /** al secondo giorno senza uscire */ quasi: number | null; /** è l'ultimo giorno di lavoro: solo allora «oggi» è davvero il giorno dopo */ recente: boolean };
/**
 * Il messaggio per la sede: com'è andata, il perché, e cosa chiudere oggi con tutti i numeri, raccolti per palmare o zona. Quello
 * che il sito non ha potuto guardare lo dice, mai «niente». Niente nomi: nelle righe che il sito tiene non ci sono.
 */
export function messaggioSede({ giorno, gruppi, s, g, palmari, quasi, recente }: PerMessaggio): string {
  const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions), pezzi: string[] = [], ciechi: string[] = [];
  if (s.affidate) pezzi.push(`*Consegnati ${n(s.consegnate ?? 0)} su ${n(s.affidate)}.*${palmari?.length ? ` Molto sotto il solito: ${palmari.slice(0, 8).map((p) => `palmare ${p.pda} (${p.consegnate} su ${p.esiti})`).join(", ")}${palmari.length > 8 ? ` e altri ${palmari.length - 8}` : ""}.` : ""}\nPerché è andata così?`);
  for (const x of GRUPPI_MATTINA) {
    if (x.id === "tempo") { if (g.tempo === null) pezzi.push(`*Exchange, Express 12, entro le 12, documenti di ritorno*\n${x.chiedi}`); continue; }
    const righe = gruppi[x.id];
    if (righe === null) { ciechi.push(x.titolo.toLowerCase()); continue; }
    if (!righe.length || spuntato(s, g, x.id)) continue;
    const posti = perPosto(righe), lungo = righe.length > MAX_RIGHE_MESSAGGIO, vista = lungo ? posti.slice(0, MAX_POSTI) : posti, resto = posti.slice(vista.length);
    pezzi.push([`*${x.titolo}: ${n(righe.length)}*`, x.chiedi, ...(righe.some((r) => r.motivo === "distribuzione") ? [`Per ${righe.filter((r) => r.motivo === "distribuzione").length === 1 ? "quello" : `i ${righe.filter((r) => r.motivo === "distribuzione").length}`} con «problemi in distribuzione» mandatemi il numero del ticket ServiceNow.`] : []), ...vista.map((p) => `- ${p.posto}: ${lungo ? p.righe.length : p.righe.map((r) => r.chiave).join(", ")}`), ...(resto.length ? [`- e altre ${resto.reduce((a, p) => a + p.righe.length, 0)} in altri ${resto.length} posti`] : [])].join("\n"));
  }
  if (quasi) pezzi.push(`*Al secondo giorno senza uscire: ${n(quasi)}*\n${recente ? "Fatele uscire oggi, prima che diventino tre giorni." : "Da allora non le vedo più uscite: cercatele subito."}`);
  // il file non dice cosa non è mai uscito: lo sa solo il Report FIFO in sede
  if (gruppi.ferme) pezzi.push("*Merce mai uscita*\nQuante righe del Report FIFO hanno FIFO ALERT = SI? Vanno caricate per prime.");
  if (ciechi.length) pezzi.push(`*Non ho potuto guardare*\nMancano le stampe per: ${ciechi.join("; ")}. Controllate voi che non resti niente aperto.`);
  return pezzi.length ? `Buongiorno, controllo GLS di ${giornoScritto(giorno)}.\n\n${pezzi.join("\n\n")}\n\nRispondetemi qui. Grazie.` : `Buongiorno, controllo GLS di ${giornoScritto(giorno)}: non c'è niente da chiudere. Grazie.`;
}

/** A che punto è una giornata, in parole: le stesse nella pagina e nell'Excel. */
export const statoRegistro = (stato: StatoGiorno, g: Pick<Giornata, "chiusaIl" | "foto"> | null) => (g?.chiusaIl ? "chiusa" : g?.foto?.riaperta ? "riaperta: stampa nuova" : g ? "cominciata" : stato === "file" ? "mancano file" : stato === "prima" ? "prima dell'inizio" : "da fare");
