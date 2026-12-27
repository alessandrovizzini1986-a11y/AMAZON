import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addGiorni } from "@/lib/costo-pacco/periods";
import { meseScritto } from "@/lib/mesi";
import { statoPerChiave } from "@/domain/casi";
import { NOME_TIPO, eSabato } from "@/domain/gls/fileGls";
import { inTempo } from "@/domain/gls/contestaPenali";
import { FAMIGLIE, attesoInTutto, type FamigliaPenale } from "@/domain/gls/penali";
import { MOTIVI_CONSEGNE, inFila, type Conteggi } from "@/domain/gls/motivi";
import { giornoBuono, riepilogo } from "@/domain/gls/controllo";
import { INIZIO_MATTINA, STAMPE_FERMA, ancoraAperte, chiedonoRitiro, conDeposito, controSolito, daChiudere, ferme, giornataVuota, giornoFerme, palmariSotto, righeLette, risolta, statoGiorno, type Giornata, type Gruppi, type RigaAperta, type Situazione, type StatoGiorno, type Voce } from "@/domain/gls/mattina";
import { datiControlloGls, totaliMandato } from "./controllo";
import { fileDelGiorno, fileGlsDal, ultimiFileGls } from "./file";
import { datiPenaliGls, pezziPenali } from "./penali";
import { datiContestazioni } from "./contestaPenali";

/**
 * Il controllo di ogni mattina di GLS (regole in `src/domain/gls/mattina.ts`). Nessun conto nuovo: la resa è quella di «Com'è andata
 * GLS», i motivi quelli delle stampe, le penali quelle di «Penali e mandati». Di suo ha solo le righe da chiudere e quello che
 * una persona scrive.
 */

/** Quanti giorni di lavoro si vedono in testa. Quelli ancora da chiudere si contano tutti, fino a quattro mesi indietro. */
export const GIORNI_IN_TESTA = 10;
const SOLITO = 20, INDIETRO = 120;

const daRiga = (r: Prisma.GlsGiornataGetPayload<object>): Giornata => ({ data: r.data, cause: r.cause, nota: r.nota, azione: r.azione, ticket: r.ticket, senzaTicket: r.senzaTicket, tempo: r.tempo, risposta: r.risposta, fatti: (r.fatti ?? {}) as Giornata["fatti"], chiusaDa: r.chiusaDa, chiusaIl: r.chiusaIl?.toISOString() ?? null, foto: r.foto as Giornata["foto"] });
export async function giornata(data: string, cli: Pick<Prisma.TransactionClient, "glsGiornata"> = db): Promise<Giornata> { const r = await cli.glsGiornata.findUnique({ where: { data } }); return r ? daRiga(r) : giornataVuota(data); }

const nomi = (xs: readonly string[]) => xs.map((x) => NOME_TIPO[x as keyof typeof NOME_TIPO] ?? x);
type Righe = {
  tutte: Gruppi; /** le righe che restano da chiudere adesso */ aperte: Gruppi; /** quante una stampa dopo ha già risolto */ risolte: number;
  /** il giorno di cui si guardano le ferme */ fermeDel: string | null; /** quante arrivano al terzo giorno se non escono oggi; null = non si sa */ quasi: number | null;
  /** la stampa c'è ma le sue righe no: non si può dire «niente da chiudere» */ nonLette: boolean; stampe: Situazione["stampe"];
};
/** Le righe da chiudere di un giorno. null = la stampa di quel giorno non c'è: non è «niente da chiudere». */
async function righeDelGiorno(giorno: string): Promise<Righe> {
  const [prec, letti, esiti, motiviRitiri] = await Promise.all([
    db.glsFile.findMany({ where: { tipo: "CONSEGNE", stato: "VALIDO", dal: { gte: addGiorni(giorno, -14), lt: giorno } }, select: { dal: true } }),
    db.glsFile.findMany({ where: { tipo: { in: ["CONSEGNE", "RITIRI_ORARIO"] }, stato: "VALIDO", dal: giorno }, select: { id: true, tipo: true } }),
    db.glsConsegneGiorno.aggregate({ where: { data: giorno }, _sum: { esiti: true, consegnate: true } }),
    db.glsRitiriZona.findMany({ where: { data: giorno }, select: { ritiri: true, fatti: true, motivi: true } }),
  ]);
  const di = (tipo: string) => letti.find((f) => f.tipo === tipo)?.id ?? null, consegne = di("CONSEGNE"), ritiri = di("RITIRI_ORARIO"), stampe = prec.flatMap((s) => s.dal ?? []);
  const terzo = consegne ? giornoFerme(giorno, stampe) : null, secondo = consegne ? giornoFerme(giorno, stampe, STAMPE_FERMA - 1) : null;
  const righe = (await db.glsRigaAperta.findMany({ where: { data: { in: [giorno, ...[terzo, secondo].filter((x): x is string => !!x)] } } })) as (RigaAperta & { fileId: string })[];
  // le righe devono venire proprio dalla stampa che vale adesso. Senza nessuna riga: è vero solo se la stampa dice che non ce ne sono
  const c = righe.filter((r) => r.data === giorno && r.genere === "CONSEGNA"), t = righe.filter((r) => r.data === giorno && r.genere === "RITIRO");
  const attesi = motiviRitiri.some(chiedonoRitiro);
  const consegneLette = righeLette(c, consegne, (esiti._sum.esiti ?? 0) > (esiti._sum.consegnate ?? 0)), ritiriLetti = righeLette(t, ritiri, attesi);
  const x = daChiudere(giorno, righe, righe.filter((r) => r.data === terzo)), ha = (g: string | null) => !!g && righe.some((r) => r.data === g);
  const cc = <T,>(v: T) => (consegne && consegneLette ? v : null), tt = <T,>(v: T) => (ritiri && ritiriLetti ? v : null);
  const tutte: Gruppi = { ritiri: tt(x.ritiri), nap: tt(x.nap), giacenze: cc(x.giacenze), consegne: cc(x.consegne), ferme: ha(terzo) ? cc(x.ferme) : null };
  return {
    tutte, aperte: ancoraAperte(tutte), risolte: Object.entries(tutte).reduce((a, [k, v]) => a + (v?.filter((r) => risolta(r, k as keyof Gruppi)).length ?? 0), 0), fermeDel: terzo,
    quasi: ha(secondo) ? cc(ferme(giorno, righe.filter((r) => r.data === secondo)).filter((r) => !risolta(r, "ferme")).length) : null,
    nonLette: (!!consegne && !consegneLette) || (!!ritiri && !ritiriLetti), stampe: { CONSEGNA: consegne, RITIRO: ritiri },
  };
}
const quante = (g: Gruppi): Situazione["aperte"] => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v?.length ?? null])) as Situazione["aperte"];

/** Quello che serve a sapere se la giornata si può chiudere, riletto adesso: lo usa anche il pulsante che la chiude. */
export async function situazione(giorno: string): Promise<Situazione> {
  const [f, m, rep, r] = await Promise.all([
    fileDelGiorno(giorno), db.mandatoRiga.aggregate({ where: { data: giorno, pda: { not: 0 } }, _sum: { cons_affid: true, cons_fatte: true, cons_shop: true } }),
    db.glsReportGiorno.findUnique({ where: { data: giorno }, select: { backlog_9002: true } }), righeDelGiorno(giorno),
  ]);
  const aff = m._sum.cons_affid ?? null;
  return { data: giorno, mancano: nomi(f.manca), affidate: aff, consegnate: aff === null ? null : (m._sum.cons_fatte ?? 0) + (m._sum.cons_shop ?? 0), deposito: rep?.backlog_9002 ?? null, stampe: r.stampe, aperte: quante(r.aperte), nonLette: r.nonLette, senzaMandato: f.nonCe.includes("MANDATO") };
}

export type GiornoInTesta = { data: string; stato: StatoGiorno; mancano: string[] };
/** I giorni attesi con il loro stato. Un giorno con il mandato e zero rotte non è di lavoro (la stessa regola di «Com'è andata GLS»): non c'è niente da controllare. */
const fermiDi = (xs: readonly { data: string; rotte: number }[]) => new Set(xs.filter((x) => !x.rotte).map((x) => x.data));
async function conStato(f: { giorno: string; manca: readonly string[] }[], fermi: ReadonlySet<string>): Promise<GiornoInTesta[]> {
  if (!f.length) return [];
  const tra = { gte: f[0].giorno, lte: f[f.length - 1].giorno };
  const c = new Set((await db.glsGiornata.findMany({ where: { data: tra, chiusaIl: { not: null } }, select: { data: true } })).map((x) => x.data));
  return f.filter((x) => !fermi.has(x.giorno)).map((x) => ({ data: x.giorno, stato: statoGiorno(x.giorno, x.manca, c.has(x.giorno)), mancano: nomi(x.manca) }));
}
const giorniInTesta = async (oggi: string, fermi: ReadonlySet<string>) => conStato(await ultimiFileGls(oggi, GIORNI_IN_TESTA), fermi);
/** I giorni in cui non si lavora, letti da soli per «Da fare»: la stessa regola di `fermiDelMese`. */
async function giorniFermi(): Promise<Set<string>> {
  const [totali, zero] = await Promise.all([totaliMandato(), db.glsForecastGiorno.findMany({ where: { fcast: 0 }, select: { data: true } })]), conMandato = new Set(totali.map((x) => x.data));
  return new Set([...fermiDi(totali), ...zero.map((x) => x.data).filter((x) => !conMandato.has(x))]);
}
/** Tutte le giornate pronte e non ancora chiuse: una saltata non si chiude da sola quando esce dagli ultimi dieci giorni. */
export async function mattineAperte(oggi: string, noti?: ReadonlySet<string>): Promise<string[]> {
  const fermi = noti ?? (await giorniFermi()), da = addGiorni(oggi, -INDIETRO);
  return (await conStato((await fileGlsDal(da > INIZIO_MATTINA ? da : INIZIO_MATTINA, oggi)).giorni.filter((x) => x.giorno >= INIZIO_MATTINA), fermi)).filter((x) => x.stato === "pronta").map((x) => x.data);
}

/** Le penali da contestare che nessuno ha ancora deciso (la stessa regola del controllo e della pagina delle contestazioni), quanto arriva ancora, e l'ultimo mese arrivato. */
async function penaliDelMattino(oggi: string) {
  const letti = await pezziPenali(), [c, p, casi] = await Promise.all([datiContestazioni(letti), datiPenaliGls(letti), db.controlloCaso.findMany({ where: { controllo: "PENALE_GLS" } })]);
  const stati = statoPerChiave(casi, "PENALE_GLS"), t = inTempo(c.xs, oggi).si.filter((x) => stati[x.id]?.stato !== "GESTITO"), mese = p.pezzi.filter((x) => x.mandato === p.ultimo);
  const per = new Map<FamigliaPenale, { quante: number; euro: number; causali: string[] }>(); for (const x of mese) { const y = per.get(x.famiglia) ?? { quante: 0, euro: 0, causali: [] }; y.quante++; y.euro += x.euro; if (!y.causali.includes(x.causale)) y.causali.push(x.causale); per.set(x.famiglia, y); }
  return {
    daContestare: t.length, entro: t.map((x) => x.entro).sort()[0] ?? null, senzaProva: c.senzaProva.filter((e) => e >= oggi).length, daArrivare: p.stima ? attesoInTutto(p.stima) : null, alGiorno: p.stima?.alGiorno ?? null,
    ultimo: p.ultimo === null ? null : { nome: meseScritto(p.ultimo), quante: mese.length, euro: mese.reduce((a, x) => a + x.euro, 0), per: [...per].map(([id, v]) => ({ id, nome: FAMIGLIE[id].nome, ...v })).sort((a, b) => b.euro - a.euro) },
  };
}

type Righe31 = Awaited<ReturnType<typeof datiControlloGls>>["righe"];
/** I giorni in cui non si lavora: il mandato a zero rotte, o GLS che ha previsto zero pacchi e nessun mandato (la vigilia di Natale). */
const fermiDelMese = (righe: Righe31) => new Set([...fermiDi(righe.filter((r) => r.haMandato).map((r) => ({ data: r.data, rotte: r.operativo ? 1 : 0 }))), ...righe.filter((r) => !r.haMandato && r.fcast === 0).map((r) => r.data)]);
/** Il registro del mese, giorno per giorno: anche i giorni attesi senza il mandato e quelli in cui qualcuno ha scritto qualcosa, che servono di più. */
function registroDi(oggi: string, mese: string, righe: Righe31, giornate: readonly Giornata[], delMeseFile: readonly GiornoInTesta[]) {
  const operativi = righe.filter((x) => x.operativo && x.data.startsWith(mese)), primo = righe.find((r) => r.operativo && r.data < oggi)?.data ?? oggi, scritte = new Map(giornate.map((x) => [x.data, x])), statoFile = new Map(delMeseFile.map((x) => [x.data, x]));
  return [...new Set([...operativi.map((x) => x.data), ...scritte.keys(), ...statoFile.keys()])].filter((x) => x < oggi && x >= primo).sort().map((data) => {
    const x = operativi.find((o) => o.data === data), y = righe.find((o) => o.data === data);
    return { data, affidate: x?.volumi!.affidate ?? null, consegnate: x?.volumi!.consegnate ?? null, deposito: y?.report?.backlog9002 ?? null, previsti: y?.fcast ?? null, stato: statoGiorno(data, statoFile.get(data)?.mancano ?? [], !!scritte.get(data)?.chiusaIl), g: scritte.get(data) ?? null };
  });
}
export type RigaRegistro = ReturnType<typeof registroDi>[number];
const giornateDi = async (mese: string) => (await db.glsGiornata.findMany({ where: { data: { gte: `${mese}-01`, lte: `${mese}-31` } }, orderBy: { data: "asc" } })).map(daRiga);
const fileDelMese = (oggi: string, mese: string, fermi: ReadonlySet<string>) => fileGlsDal(`${mese}-01`, oggi).then((x) => conStato(x.giorni.filter((y) => y.giorno.startsWith(mese)), fermi));
/** Solo il registro di un mese, senza il resto della pagina: lo usa l'Excel. */
export async function registroGls(oggi: string, mese: string): Promise<RigaRegistro[]> {
  const { righe } = await datiControlloGls(oggi), [giornate, file] = await Promise.all([giornateDi(mese), fileDelMese(oggi, mese, fermiDelMese(righe))]);
  return registroDi(oggi, mese, righe, giornate, file);
}

export async function datiMattina(oggi: string, chiesto: string | null) {
  const d = await datiControlloGls(oggi), fermi = fermiDelMese(d.righe);
  const [testa, aperte] = await Promise.all([giorniInTesta(oggi, fermi), mattineAperte(oggi, fermi)]);
  const conMandato = d.righe.filter((r) => r.operativo && r.data < oggi).map((r) => r.data), ultimo = conMandato.at(-1) ?? null;
  // il giorno da controllare: il più vecchio pronto e non ancora chiuso; se sono tutti chiusi, l'ultimo con il mandato
  const giorno = (chiesto && chiesto < oggi && chiesto >= (conMandato[0] ?? oggi) ? chiesto : null) ?? aperte[0] ?? ultimo;
  if (!giorno) return { testa, giorno: null } as const;
  const mese = giorno.slice(0, 7), riga = d.righe.find((r) => r.data === giorno) ?? null, sabato = eSabato(giorno);
  // un sabato si confronta con i sabati lavorati, un giorno di settimana con i giorni di settimana
  const prima = d.righe.filter((r) => r.data < giorno && (sabato ? eSabato(r.data) && r.operativo : giornoBuono(r))).slice(-SOLITO);
  const [file, r, g, palmari, giornate, penali, delMeseFile] = await Promise.all([
    fileDelGiorno(giorno), righeDelGiorno(giorno), giornata(giorno),
    db.glsConsegneGiorno.findMany({ where: { data: { gte: addGiorni(giorno, -35), lte: giorno } }, select: { data: true, pda: true, esiti: true, consegnate: true, motivi: true } }),
    giornateDi(mese),
    penaliDelMattino(oggi).catch((e) => { console.error("[mattina GLS] penali", e); return null; }),
    fileDelMese(oggi, mese, fermi),
  ]);
  const del = palmari.filter((p) => p.data === giorno), prec = palmari.filter((p) => p.data < giorno);
  // i motivi del giorno contro quelli di una giornata normale: la mediana delle stampe prima, zero compreso
  const perGiorno = new Map<string, Conteggi>();
  for (const p of palmari) { const m = perGiorno.get(p.data) ?? {}; for (const [k, v] of Object.entries((p.motivi ?? {}) as Conteggi)) m[k] = (m[k] ?? 0) + v; perGiorno.set(p.data, m); }
  const conMotivi = new Set(palmari.filter((p) => p.motivi !== null).map((p) => p.data)), stampePrima = [...perGiorno.keys()].filter((x) => x < giorno && conMotivi.has(x)).sort().slice(-SOLITO), v = riga?.volumi ?? null;
  // una stampa letta prima che il sito tenesse i motivi non ne ha: è «non lo so», non zero
  const motivi = del.some((p) => p.motivi !== null) ? inFila(perGiorno.get(giorno) ?? {}, MOTIVI_CONSEGNE).map((m) => ({ ...m, solito: controSolito(m.quanti, stampePrima.map((x) => perGiorno.get(x)![m.id] ?? 0))?.solito ?? null })) : null;
  const voce = (nome: string, di: (x: (typeof d.righe)[number]) => number | null | undefined): Voce[] => { const c = riga ? controSolito(di(riga), prima.map(di)) : null; return c ? [{ nome, c }] : []; };
  const voci = [
    ...voce("Pacchi affidati", (x) => x.volumi?.affidate), ...voce("Rotte", (x) => x.volumi?.rotte), ...voce("Pacchi per rotta", (x) => x.volumi?.affidatePerRotta), ...voce("Ritiri affidati", (x) => x.volumi?.ritiriAffidati),
    ...voce("Merce rimasta in deposito", (x) => x.report?.backlog9002), ...voce("Autisti in malattia", (x) => x.report?.malattie),
  ];
  const perResa = (x: (typeof d.righe)[number]) => ({ affidate: x.volumi!.affidate, consegnate: x.volumi!.consegnate, deposito: x.report?.backlog9002 ?? null });
  const operativi = d.righe.filter((x) => x.operativo && x.data.startsWith(mese)), finora = operativi.filter((x) => x.data <= giorno), registro = registroDi(oggi, mese, d.righe, giornate, delMeseFile);
  const s: Situazione = { data: giorno, mancano: nomi(file.manca), affidate: v?.affidate ?? null, consegnate: v?.consegnate ?? null, deposito: riga?.report?.backlog9002 ?? null, stampe: r.stampe, aperte: quante(r.aperte), nonLette: r.nonLette, senzaMandato: file.nonCe.includes("MANDATO") };
  return {
    testa, aperte, giorno, recente: giorno >= (testa.at(-1)?.data ?? giorno), fermo: fermi.has(giorno), stato: statoGiorno(giorno, file.manca, !!g.chiusaIl), file: { nonCe: nomi(file.nonCe), nonPrevisti: nomi(file.nonPrevisti) }, volumi: v, fcast: riga?.fcast ?? null, situazione: s,
    righe: r.aperte, risolte: r.risolte, quasi: r.quasi, fermeDel: r.fermeDel, g, motivi, voci, palmari: del.length ? palmariSotto(del, prec) : null, penali,
    mese: { ...riepilogo(d.righe.filter((x) => x.data.startsWith(mese) && x.data <= giorno)), conDeposito: conDeposito(finora.map(perResa)), senzaMandato: registro.filter((x) => x.data <= giorno && x.affidate === null).length },
    delGiorno: v ? conDeposito([perResa(riga!)]) : null,
    registro,
  };
}
export type DatiMattina = Extract<Awaited<ReturnType<typeof datiMattina>>, { giorno: string }>;
