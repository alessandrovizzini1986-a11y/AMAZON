import "server-only";
import { db } from "@/lib/db";
import { addGiorni } from "@/lib/costo-pacco/periods";
import { meseScritto } from "@/lib/mesi";
import { statoPerChiave } from "@/domain/casi";
import { FAMIGLIE, cosaDice, entroIl, mandatiInTempo, type Pezzo } from "@/domain/gls/penali";
import { dataDelNome, eSabato } from "@/domain/gls/fileGls";
import { SOCIETA_NOSTRA } from "@/domain/gls/rotte";
import { MOTIVI_CONSEGNE, inFila, type Conteggi } from "@/domain/gls/motivi";
import { REGOLE_DELLA_FAMIGLIA, regole, regoleDellaCausale } from "@/content/regoleGls";
import { SENZA_MOTIVO, chiedonoRitiro, conDeposito, daChiudere, giornoFerme, nomeCausa, nomeMotivo, palmariSotto, righeLette, risolta, riuscita, spuntato, statoRegistro, type RigaAperta } from "@/domain/gls/mattina";
import { datiContestazioni } from "./contestaPenali";
import { datiPenaliGls, pezziPenali } from "./penali";
import { registroGls } from "./mattina";
import { DA_CONTESTARE, NON_CERCATA, type DatiExcelMattina, type RigaXls, type StatoStampa, type VoceXls } from "./mattinaExcel";

/**
 * Quello che serve all'Excel del controllo di ogni mattina (`mattinaExcel.ts`), per un mese. Il registro dei giorni è quello della
 * pagina; le righe da chiudere si dividono con la stessa regola (`daChiudere`). I totali per la prova del nove si leggono a parte.
 */
const soldi = (x: number) => `${x.toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" } as unknown as Intl.NumberFormatOptions)} €`;
const it = (g: string) => g.split("-").reverse().join("/");
/** Un file chiamato con un'altra data è una prova che non si trova: si dice nella cella. */
export function nomeConData(nome: string, data: string): string {
  const scritta = dataDelNome(nome);
  return scritta && scritta !== data ? `${nome} (nome sbagliato: dentro è il ${it(data)})` : nome;
}
/** «1, 22 e 23»: i giorni di un mese in fila, se sono pochi. */
export const giorniScritti = (xs: readonly string[]) => { const n = xs.map((x) => String(Number(x.slice(8)))); return n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} e ${n.at(-1)}`; };

type Aperta = RigaAperta & { fileId: string };
export async function datiExcelMattina(mese: string, oggi: string): Promise<DatiExcelMattina | null> {
  const ultimo = new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5, 7)), 0)).toISOString().slice(0, 10);
  if (`${mese}-01` >= oggi) return null;
  const reg = await registroGls(oggi, mese);
  if (!reg.length) return null;
  const dal = addGiorni(`${mese}-01`, -14), anno = mese.slice(0, 4);
  const operativi = reg.filter((x) => x.affidate !== null), delMese = { gte: `${mese}-01`, lte: `${mese}-31` };
  // i mandati con delle penali ancora in tempo: a gennaio ci sono anche quelli di dicembre
  const primoInTempo = mandatiInTempo(oggi).at(-1) ?? oggi.slice(0, 7), vale = (mandato: string) => mandato.startsWith(anno) || mandato >= primoInTempo, letti = await pezziPenali();
  const [file, aperte, palmari, zone, mandato, sanz, penali, cont, casi, esitiMese] = await Promise.all([
    db.glsFile.findMany({ where: { tipo: { in: ["CONSEGNE", "RITIRI_ORARIO"] }, stato: "VALIDO", dal: { gte: dal, lte: `${mese}-31` } }, select: { id: true, tipo: true, dal: true, nome: true } }),
    db.glsRigaAperta.findMany({ where: { data: { gte: dal, lte: `${mese}-31` } } }) as Promise<Aperta[]>,
    db.glsConsegneGiorno.findMany({ where: { data: { gte: addGiorni(`${mese}-01`, -35), lte: `${mese}-31` } }, select: { data: true, pda: true, esiti: true, consegnate: true, motivi: true }, orderBy: [{ data: "asc" }, { pda: "asc" }] }),
    db.glsRitiriZona.findMany({ where: { data: delMese }, select: { data: true, ritiri: true, fatti: true, motivi: true } }),
    // solo i giorni che il registro ha: un giorno senza rotte o il mandato di oggi non sono nel foglio Giorni
    db.mandatoRiga.aggregate({ where: { data: { in: operativi.map((x) => x.data) }, pda: { not: 0 } }, _sum: { cons_affid: true, cons_fatte: true, cons_shop: true } }),
    db.mandatoSanzione.aggregate({ where: { societaCod: SOCIETA_NOSTRA, OR: [{ data: { gte: `${anno}-01-01`, lte: `${anno}-12-31` } }, { data: { gte: `${primoInTempo}-01` } }] }, _sum: { totale: true } }),
    datiPenaliGls(letti), datiContestazioni(letti), db.controlloCaso.findMany({ where: { controllo: "PENALE_GLS" } }),
    db.glsConsegneGiorno.aggregate({ where: { data: delMese }, _sum: { esiti: true, consegnate: true } }),
  ]);
  const nomeFile = new Map(file.map((f) => [f.id, nomeConData(f.nome, f.dal ?? "")])), stampe = file.filter((f) => f.tipo === "CONSEGNE").flatMap((f) => f.dal ?? []), idDi = (tipo: string, g: string) => file.find((f) => f.tipo === tipo && f.dal === g)?.id ?? null;
  const perGiorno = new Map<string, Aperta[]>(); for (const r of aperte) perGiorno.set(r.data, [...(perGiorno.get(r.data) ?? []), r]);
  // la stessa regola della pagina: la stampa può esserci e le sue righe no (fino a ottobre 2026 non sono mai state lette)
  const nonRiusciteIl = (g: string) => palmari.filter((p) => p.data === g).reduce((a, p) => a + p.esiti - p.consegnate, 0);
  const statoStampa = (genere: RigaAperta["genere"], g: string): StatoStampa => {
    const id = idDi(genere === "CONSEGNA" ? "CONSEGNE" : "RITIRI_ORARIO", g); if (!id) return "no";
    return righeLette((perGiorno.get(g) ?? []).filter((r) => r.genere === genere), id, genere === "CONSEGNA" ? nonRiusciteIl(g) > 0 : zone.some((z) => z.data === g && chiedonoRitiro(z))) ? "sì" : "non letta";
  };
  const stampa = new Map(reg.map((x) => [x.data, { c: statoStampa("CONSEGNA", x.data), r: statoStampa("RITIRO", x.data) }]));
  const voce = (g: RigaXls["gruppo"], r: RigaAperta): VoceXls => (g === "ritiri" ? "Ritiro da chiarire" : g === "nap" ? "Ritiro a vuoto" : g === "giacenze" ? "Giacenza da aprire" : g === "ferme" ? "Ferma da tre giorni" : r.motivo === "senzaEsito" ? "Consegna senza esito" : "Consegna senza motivo");
  const righe: RigaXls[] = [], fermeDel = new Map<string, string>();
  for (const { data, g: scritto } of reg) {
    const s = stampa.get(data)!, terzo = s.c === "sì" ? giornoFerme(data, stampe) : null, vecchie = terzo ? perGiorno.get(terzo) ?? [] : [], ids = { CONSEGNA: idDi("CONSEGNE", data), RITIRO: idDi("RITIRI_ORARIO", data) };
    if (terzo && vecchie.length) fermeDel.set(data, terzo);
    const delGiorno = (perGiorno.get(data) ?? []).filter((r) => (r.genere === "CONSEGNA" ? s.c : s.r) === "sì");
    for (const [g, xs] of Object.entries(daChiudere(data, delGiorno, vecchie)) as [RigaXls["gruppo"], Aperta[]][]) {
      // la spunta della pagina vale per le righe che restavano da chiudere
      const restano = xs.filter((r) => !risolta(r, g)).length, fatto = !!scritto && spuntato({ aperte: { ritiri: null, nap: null, giacenze: null, consegne: null, ferme: null, [g]: restano }, stampe: ids }, scritto, g);
      for (const r of xs) righe.push({ giorno: data, gruppo: g, voce: voce(g, r), chiave: r.chiave, pda: r.pda, zona: r.zona, motivo: nomeMotivo(r), data: r.data, ora: r.ora, file: nomeFile.get(r.fileId) ?? "", riga: r.riga, dopo: riuscita(r) ? "riuscita" : g === "giacenze" && r.giacenzaIl ? "giacenza aperta" : r.rivista ? "non riuscita" : null, rivista: riuscita(r) ? r.riuscitaIl ?? r.rivista : g === "giacenze" && r.giacenzaIl ? r.giacenzaIl : r.rivista, sistemata: fatto && !risolta(r, g) });
    }
  }
  const motivi = [...new Set(palmari.map((p) => p.data))].filter((g) => g.startsWith(mese)).flatMap((data) => {
    const c: Conteggi = {}; for (const p of palmari) if (p.data === data) for (const [k, v] of Object.entries((p.motivi ?? {}) as Conteggi)) c[k] = (c[k] ?? 0) + v;
    return inFila(c, MOTIVI_CONSEGNE).map((m) => ({ data, nome: m.nome, noi: m.daGuardare, quanti: m.quanti }));
  });
  // una penale si riconosce dalla riga del mandato: lo stesso numero può esserci due volte, e solo la seconda è un doppione
  const stati = statoPerChiave(casi, "PENALE_GLS"), nonCercate = new Set(cont.nonCercate), sua = (p: Pezzo) => cont.xs.filter((c) => c.numero === p.chiave && c.mandato === p.mandato && c.origine.causale === p.causale && c.origine.riga === (p.sanzione.rigaFile ?? null) && c.origine.fileId === (p.sanzione.fileId ?? null));
  const scaduti = ", ma i 30 giorni sono passati", contesta = (p: Pezzo): string => {
    const tempo = entroIl(p.mandato) >= oggi ? "" : scaduti, xs = sua(p), aperta = xs.find((x) => stati[x.id]?.stato !== "GESTITO");
    if (aperta) return `${DA_CONTESTARE}${tempo}`;
    if (xs.length) return `decisa: ${stati[xs[0].id]?.nota ?? "senza nota"}`;
    if (!p.chiave) return "nella nota non c'è il numero: non si sa";
    if (nonCercate.has(p.chiave)) return `${NON_CERCATA}${tempo}`;
    return p.traccia ? "i nostri file non la smentiscono" : "non trovata nei nostri file: non si sa";
  };
  const elenco = penali.pezzi.filter((p) => vale(p.mandato)).map((p) => ({ p, esito: contesta(p) })), primaPenale = (e: string) => (e === DA_CONTESTARE ? 0 : 1);
  elenco.sort((a, b) => primaPenale(a.esito) - primaPenale(b.esito) || (primaPenale(a.esito) === 0 ? a.p.mandato.localeCompare(b.p.mandato) : b.p.mandato.localeCompare(a.p.mandato)) || a.p.causale.localeCompare(b.p.causale));
  const daMandare = elenco.filter((x) => x.esito === DA_CONTESTARE), prima = daMandare[0], chiedo = (p: Pezzo) => sua(p).reduce((a, x) => a + x.chiedo, 0);
  // dove sta scritto: la prima riga delle stampe con quel numero, o la riga del mandato per un doppione
  const doppione = (p: Pezzo) => sua(p).find((x) => !x.alleghiProve)?.origine ?? null, provaDi = (p: Pezzo) => sua(p)[0]?.prove[0] ?? p.traccia?.righe?.[0] ?? null, nomiProve = new Map((await db.glsFile.findMany({ where: { id: { in: [...new Set(elenco.flatMap(({ p }) => provaDi(p)?.file ?? []))] } }, select: { id: true, nome: true, dal: true } })).map((f) => [f.id, nomeConData(f.nome, f.dal ?? "")]));
  const leggibile = (genere: RigaAperta["genere"]) => reg.filter((x) => (genere === "CONSEGNA" ? stampa.get(x.data)!.c : stampa.get(x.data)!.r) === "sì").map((x) => x.data);
  const [ritiri, giacenze, spiegare] = await Promise.all([
    db.glsRigaAperta.count({ where: { genere: "RITIRO", data: { in: leggibile("RITIRO") } } }), db.glsRigaAperta.count({ where: { genere: "CONSEGNA", giacenza: true, data: { in: leggibile("CONSEGNA") } } }),
    db.glsRigaAperta.count({ where: { genere: "CONSEGNA", motivo: { in: [...SENZA_MOTIVO] }, data: { in: leggibile("CONSEGNA") } } }),
  ]);
  const buchi = reg.filter((x) => { const s = stampa.get(x.data)!; return eSabato(x.data) ? s.c === "non letta" || s.r === "non letta" : s.c !== "sì" || s.r !== "sì"; }).map((x) => x.data);
  return {
    mese, nome: meseScritto(mese), scaricatoIl: new Date().toISOString(), inCorso: oggi <= ultimo, righe, motivi,
    senzaStampe: giorniScritti(buchi), giorniSenzaStampe: buchi.length, senzaMandato: giorniScritti(reg.filter((x) => x.affidate === null).map((x) => x.data)), senzaReport: giorniScritti(operativi.filter((x) => x.deposito === null).map((x) => x.data)),
    giorni: reg.map((x) => ({ data: x.data, affidate: x.affidate, consegnate: x.consegnate, deposito: x.deposito, previsti: x.previsti, stampaConsegne: stampa.get(x.data)!.c, stampaRitiri: stampa.get(x.data)!.r, fermeDel: fermeDel.get(x.data) ?? null, cause: x.g?.cause.map(nomeCausa).join(", ") ?? "", nota: x.g?.nota ?? "", tempo: x.g?.tempo ?? null, risposta: x.g?.risposta ?? "", azione: x.g?.azione ?? "", ticket: x.g?.ticket || (x.g?.senzaTicket ? "non aperto" : ""), stato: statoRegistro(x.stato, x.g), chiusaDa: x.g?.chiusaDa ?? "" })),
    palmari: palmari.map((p) => ({ data: p.data, pda: p.pda, esiti: p.esiti, consegnate: p.consegnate })),
    penali: elenco.map(({ p, esito }) => ({
      mandato: p.mandato, causale: p.causale, famiglia: FAMIGLIE[p.famiglia].nome, numero: p.chiave, euro: p.euro, giorno: p.traccia?.giorno ?? null, dove: p.traccia?.pda ? `palmare ${p.traccia.pda}` : p.traccia?.zona ? `zona ${p.traccia.zona}` : "",
      // per quelle da contestare il perché intero: «consegnata alle 12:08» da solo sembra dare ragione a GLS
      dicono: sua(p).map((x) => x.perche).join(" ") || cosaDice(p), esito, chiedo: sua(p).length ? chiedo(p) : null, file: doppione(p)?.file ?? nomiProve.get(provaDi(p)?.file ?? "") ?? "", riga: doppione(p)?.riga ?? provaDi(p)?.riga ?? null,
      sigle: regole(p.famiglia === "altro" ? regoleDellaCausale(p.causale) : REGOLE_DELLA_FAMIGLIA[p.famiglia]).map((r) => r.sigla).join(", "),
    })),
    penaliDi: elenco.some(({ p }) => !p.mandato.startsWith(anno)) ? `nel ${anno}, e quelle ancora in tempo` : `nel ${anno}`,
    scade: prima ? `${daMandare.length === 1 ? "Scade" : "La prima scade"} il ${it(entroIl(prima.p.mandato))}: chiedi indietro ${soldi(chiedo(prima.p))}, GLS ne ha messi ${soldi(prima.p.euro)}. La lettera si prepara sul sito, in «Contesta le penali GLS».` : null,
    alGiorno: penali.stima?.alGiorno ?? null,
    sito: {
      affidate: operativi.length ? mandato._sum.cons_affid ?? 0 : null, consegnate: operativi.length ? (mandato._sum.cons_fatte ?? 0) + (mandato._sum.cons_shop ?? 0) : null, daChiudere: ritiri + giacenze + spiegare, resaContratto: conDeposito(operativi.map((x) => ({ affidate: x.affidate!, consegnate: x.consegnate!, deposito: x.deposito })))?.resa ?? null,
      penali: Math.abs(Number(sanz._sum.totale ?? 0)), nonRiuscite: (esitiMese._sum.esiti ?? 0) - (esitiMese._sum.consegnate ?? 0),
      // la stessa funzione della pagina, giorno per giorno
      inMeno: [...new Set(palmari.map((p) => p.data))].filter((g) => g.startsWith(mese)).reduce((a, g) => a + palmariSotto(palmari.filter((p) => p.data === g), palmari.filter((p) => p.data < g && p.data >= addGiorni(g, -35))).reduce((x, p) => x + p.perse, 0), 0),
    },
  };
}
