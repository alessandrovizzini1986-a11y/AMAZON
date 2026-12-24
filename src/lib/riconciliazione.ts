import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { PERSONE_PER_MESE } from "@/domain/personale/recapBuste";
import { inForzaAl } from "@/domain/personale/organico";
import { inScadenzaNelMese, riepilogoStd } from "@/domain/personale/std";
import { capacitaInsieme } from "@/domain/flotta/capacita";
import { furgoniDisponibili } from "@/domain/flotta/stati";
import { ultimaQueryStd } from "@/lib/personale/std";
import { rolExfInScadenza } from "@/lib/personale/rolExf";
import { confrontaPersone, voceMancante, type Blocco, type Pezzo, type PersonaRaccordo } from "@/domain/raccordo";
import { percorsoMenu } from "@/components/navModel";

/** Dipendenti e somministrati stanno nella stessa scheda di Buste paga: il posto si legge dal menu, la scheda si chiama così. */
const ORGANICO = percorsoMenu("/personale-buste", "Organico e somministrati"), TRACKING = percorsoMenu("/personale-buste", "Tracking"), FINE_MESE = percorsoMenu("/presenze/fine-mese", "Fine mese");
const CEDOLINI = percorsoMenu("/personale-buste/archivio"), FERIE = percorsoMenu("/costi/ferie"), ELENCO = percorsoMenu("/vehicles");

/**
 * Totali a confronto con il raccordo (review del 15/12/2026 e prompt «sito intelligente», fase 2): per ogni grandezza un
 * totale di riferimento e, per ogni pagina che la conta in un altro modo, i pezzi che spiegano la differenza. Le persone si
 * abbinano per codice fiscale (organico HR, tracking, buste); quello che non ha una ragione buona è un'eccezione con la sua
 * causa probabile. Regole in src/domain/raccordo.ts; nessun conto nuovo: le stesse regole delle pagine.
 */
export type { Blocco } from "@/domain/raccordo";

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const gm = (d: string) => d.split("-").reverse().join("/");
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const fineMese = (m: string) => { const [a, mm] = m.split("-").map(Number); return new Date(Date.UTC(a, mm, 0)).toISOString().slice(0, 10); };
const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const etichetta = (p: PersonaRaccordo) => `${p.nome || "senza nome"} (${p.station || "—"})`;
const pezzo = (testo: string, persone: PersonaRaccordo[], segno: 1 | -1, eccezione?: Pezzo["eccezione"]): Pezzo => ({ testo, valore: segno * persone.length, nomi: persone.map(etichetta), ...(eccezione ? { eccezione } : {}) });

export async function totaliAConfronto(): Promise<Blocco[]> {
  const oggi = oggiRoma(), adesso = new Date(), mezzanotte = new Date(`${oggi}T00:00:00Z`);
  const [orgV, std, veicoli, stations, nonAmazon, mT, mB] = await Promise.all([
    db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }),
    ultimaQueryStd().catch(() => null),
    db.vehicle.groupBy({ by: ["stationId", "stato"], _count: { _all: true } }),
    db.station.findMany({ select: { id: true, code: true, active: true } }),
    getConfigStringArray("appalto.nonAmazon.stationCodes").catch(() => [] as string[]),
    db.trackingPersonaMese.findFirst({ where: { gruppo: "SIC" }, orderBy: { mese: "desc" }, select: { mese: true } }).then((r) => r?.mese ?? null),
    db.bustaCedolino.findFirst({ where: { gruppo: "SIC", totCompetenze: { not: null } }, orderBy: { meseBusta: "desc" }, select: { meseBusta: true } }).then((r) => r?.meseBusta ?? null),
  ]);
  const [org, track, buste] = await Promise.all([
    orgV ? db.organicoPersona.findMany({ where: { versione: orgV.versione }, select: { cf: true, cognome: true, nome: true, station: true, dataAssunzione: true, dataCessazione: true } }) : [],
    mT ? db.trackingPersonaMese.findMany({ where: { gruppo: "SIC", mese: mT }, select: { cf: true, chiave: true, nome: true, station: true } }) : [],
    mB ? db.bustaCedolino.findMany({ where: { gruppo: "SIC", meseBusta: mB, totCompetenze: { not: null } }, select: { cf: true, nome: true, station: true } }) : [],
  ]);
  const blocchi: Blocco[] = [];

  // ── SIC: riferimento = organico HR in forza oggi, tutte le station
  const persOrg = org.map((p) => ({ cf: p.cf, nome: `${p.cognome} ${p.nome}`.trim(), station: p.station, assunto: iso(p.dataAssunzione), cessato: iso(p.dataCessazione), forza: inForzaAl(p, adesso), forzaCrusc: inForzaAl(p, mezzanotte) }));
  const forza = persOrg.filter((p) => p.forza);
  const inOrg = new Map(persOrg.map((p) => [p.cf, p]));
  const fuoriDs = new Map<string, PersonaRaccordo[]>();
  for (const p of persOrg) if (p.forzaCrusc && !DS_FATTURATO.includes(dsAmazon(p.station))) fuoriDs.set(p.station || "senza station", [...(fuoriDs.get(p.station || "senza station") ?? []), p]);
  const voceSic: Blocco["voci"] = [
    { pagina: ORGANICO, href: "/personale-buste?scheda=organico", etichetta: "in forza oggi", valore: orgV ? forza.length : null, riferimento: true, pezzi: [],
      regola: `In forza oggi nell'ultimo file HR${orgV ? ` (${nomeMese(orgV.versione)})` : ""}, in tutte le station del file. È il totale di riferimento.` },
    { pagina: "Cruscotto", href: "/cruscotto", etichetta: "Persone SIC", valore: orgV ? persOrg.filter((p) => p.forzaCrusc && DS_FATTURATO.includes(dsAmazon(p.station))).length : null,
      regola: "In forza oggi nell'ultimo file HR, solo nelle 7 DS Amazon (DLZ3 con DLZ2, DVN5 e DVN6 con DVN1).",
      pezzi: [...fuoriDs].map(([s, ps]) => pezzo(`in forza in ${s}, fuori dalle 7 DS`, ps, -1)) },
  ];
  // tracking dell'ultimo mese salvato contro chi è in forza oggi
  if (mT && orgV) {
    const fineT = fineMese(mT);
    const tr: PersonaRaccordo[] = track.map((t) => ({ cf: t.cf || t.chiave, nome: t.nome, station: t.station }));
    const c = confrontaPersone(tr, forza);
    const usciti = c.soloA.filter((p) => inOrg.has(p.cf)), sconosciuti = c.soloA.filter((p) => !inOrg.has(p.cf));
    const assuntiDopo = c.soloB.filter((p) => (p.assunto ?? "") > fineT), senzaTracking = c.soloB.filter((p) => (p.assunto ?? "") <= fineT);
    voceSic.push({ pagina: TRACKING, href: "/personale-buste?scheda=tracking", etichetta: `nel tracking di ${nomeMese(mT)}`, valore: track.length,
      regola: `Persone SIC con le ore scritte dalle station nel tracking del mese (${FINE_MESE}): chi ha lavorato almeno un giorno, anche se poi è uscito.`,
      pezzi: [
        pezzo(`usciti dopo ${nomeMese(mT)}: nel tracking, oggi non più in forza`, usciti, 1),
        pezzo("nel tracking con un codice fiscale scritto diverso da quello del file HR", c.coppie.map((x) => x.a), 1, {
          causa: `Stessa station e codice fiscale diverso di ${[...new Set(c.coppie.map((x) => x.diversi))].sort().join(" o ")} caratteri (o stesso nome): quasi certamente un errore di battitura nel tracking.`,
          azione: "Correggi il codice fiscale nel file del tracking della station e rifai il Fine mese di quel mese, in Presenze Amazon.", href: "/presenze/fine-mese",
          impatto: "Il confronto tracking–busta non trova queste persone: risultano senza tracking e il loro goduto di ferie e ROL non entra nella stima." }),
        pezzo("le stesse persone, nel file HR con il codice giusto", c.coppie.map((x) => x.b), -1),
        pezzo("nel tracking con un codice fiscale che il file HR non ha", sconosciuti, 1, {
          causa: "La persona non è nell'ultimo file HR: assunta dopo il file, oppure codice fiscale sbagliato nel tracking.", azione: "Controlla la persona in Buste paga → Cedolini e nel prossimo file HR.", href: "/personale-buste?scheda=organico",
          impatto: "Non conta nelle persone del Cruscotto e nei controlli che usano il file HR." }),
        pezzo(`assunti dopo ${nomeMese(mT)}`, assuntiDopo, -1),
        pezzo(`in forza a ${nomeMese(mT)} ma non nel tracking`, senzaTracking, -1, {
          causa: "La station non ha scritto la persona nel tracking del mese (oppure l'ha scritta con un codice fiscale che non si abbina).", azione: "Chiedi alla station il tracking della persona e rifai il Fine mese.", href: "/presenze/fine-mese",
          impatto: `Le sue ore di ${nomeMese(mT)} mancano dalla stima del costo e dal confronto tracking–busta.` }),
      ] });
  } else voceSic.push(voceMancante({ pagina: TRACKING, href: "/personale-buste?scheda=tracking", etichetta: mT ? `nel tracking di ${nomeMese(mT)}` : "nel tracking del mese",
    regola: mT ? "Non si può confrontare: manca il file HR con chi è in forza." : `Non si può confrontare: nel sito non c'è ancora nessun tracking salvato con ${FINE_MESE}.` }, mT ? track.length : null));
  // buste dell'ultimo mese in archivio contro chi è in forza oggi
  if (mB && orgV) {
    const fineB = fineMese(mB);
    const gls = buste.filter((b) => b.station === "GLS"), amz = buste.filter((b) => b.station !== "GLS");
    const senzaCf = amz.filter((b) => !b.cf);
    const visti = new Map<string, PersonaRaccordo>();
    for (const b of amz) if (b.cf && !visti.has(b.cf)) visti.set(b.cf, { cf: b.cf, nome: b.nome, station: b.station });
    const doppi = amz.filter((b) => b.cf).length - visti.size;
    // i cedolini senza codice fiscale entrano nel confronto con un codice finto: si abbinano solo per nome
    const finti = senzaCf.map((x, i) => ({ cf: `?${i}`, nome: x.nome, station: x.station }));
    const c0 = confrontaPersone([...visti.values(), ...finti], forza);
    const senzaCfAbbinati = c0.coppie.filter((x) => x.a.cf.startsWith("?"));
    const c = { ...c0, coppie: c0.coppie.filter((x) => !x.a.cf.startsWith("?")), soloA: c0.soloA.filter((p) => !p.cf.startsWith("?")) };
    const senzaCfSoli = c0.soloA.filter((p) => p.cf.startsWith("?"));
    const usciti = c.soloA.filter((p) => inOrg.has(p.cf)), sconosciuti = c.soloA.filter((p) => !inOrg.has(p.cf));
    const assuntiDopo = c.soloB.filter((p) => (p.assunto ?? "") > fineB), senzaBusta = c.soloB.filter((p) => (p.assunto ?? "") <= fineB);
    voceSic.push({ pagina: `${CEDOLINI} → ${PERSONE_PER_MESE}`, href: "/personale-buste/archivio?vista=recap", etichetta: `con una busta a ${nomeMese(mB)}`, valore: buste.length,
      regola: "Cedolini SIC con importi nell'ultimo mese in archivio, tutte le station, GLS compreso. È un mese passato, non oggi.",
      pezzi: [
        { testo: "buste GLS (il file HR dell'organico non ha GLS)", valore: gls.length },
        pezzo(`usciti dopo: hanno la busta di ${nomeMese(mB)}, oggi non più in forza`, usciti, 1),
        ...(doppi ? [{ testo: "cedolini in più per la stessa persona", valore: doppi }] : []),
        pezzo("cedolini senza codice fiscale letto, di una persona in forza (abbinati per nome)", senzaCfAbbinati.map((x) => x.a), 1, {
          causa: "Il lettore dei PDF non ha trovato il codice fiscale nel cedolino; il nome e la station sono quelli di una persona in forza.", azione: "Apri il cedolino in Buste paga → Cedolini e controlla il PDF del mese: va ricaricato con il codice fiscale.", href: `/personale-buste/archivio?mese=${mB}&gruppo=SIC`,
          impatto: "Il cedolino non si abbina alla persona: niente saldi, controlli e costo per rotta da quella busta." }),
        pezzo("le stesse persone, nel file HR", senzaCfAbbinati.map((x) => x.b), -1),
        pezzo("cedolini senza codice fiscale letto", senzaCfSoli, 1, {
          causa: "Il lettore dei PDF non ha trovato il codice fiscale nel cedolino, e il nome non corrisponde a nessuno nel file HR.", azione: "Apri il cedolino in Buste paga → Cedolini e controlla il PDF del mese.", href: `/personale-buste/archivio?mese=${mB}&gruppo=SIC`,
          impatto: "Il cedolino non si abbina alla persona: niente saldi, controlli e costo per rotta da quella busta." }),
        pezzo("busta con un codice fiscale scritto diverso da quello del file HR", c.coppie.map((x) => x.a), 1, {
          causa: "Stessa station e codice fiscale quasi uguale (o stesso nome).", azione: "Controlla il codice fiscale nel file HR e nella busta.", href: "/personale-buste?scheda=organico",
          impatto: "Busta e scheda HR non si abbinano." }),
        pezzo("le stesse persone, nel file HR", c.coppie.map((x) => x.b), -1),
        pezzo("busta di una persona che il file HR non ha", sconosciuti, 1, {
          causa: "La persona ha la busta ma non è nell'ultimo file HR: file HR incompleto o codice fiscale diverso.", azione: "Controlla la persona nel prossimo file HR («Organico e somministrati»).", href: "/personale-buste?scheda=organico",
          impatto: "Non conta nelle persone in forza del Cruscotto e nei controlli che usano il file HR." }),
        pezzo(`assunti dopo ${nomeMese(mB)}`, assuntiDopo, -1),
        pezzo(`in forza a ${nomeMese(mB)} ma senza busta`, senzaBusta, -1, {
          causa: "Nessun cedolino del mese per una persona in forza: aspettativa o assenza lunga senza paga, oppure cedolino non caricato.", azione: "Guarda la persona in Buste paga → Cedolini: se lavora, manca la sua busta nel PDF del mese.", href: `/personale-buste/archivio?mese=${mB}&gruppo=SIC`,
          impatto: "Se lavora, manca il suo costo del mese; se è in aspettativa, va bene così." }),
      ] });
  } else voceSic.push(voceMancante({ pagina: `${CEDOLINI} → ${PERSONE_PER_MESE}`, href: "/personale-buste/archivio?vista=recap", etichetta: mB ? `con una busta a ${nomeMese(mB)}` : "con una busta nel mese",
    regola: mB ? "Non si può confrontare: manca il file HR con chi è in forza." : "Non si può confrontare: nell'archivio delle buste non c'è ancora nessun cedolino con gli importi." }, mB ? buste.length : null));
  // ROL ed ex festività da far godere (Controlli): un sottoinsieme, non un organico. La review lo leggeva come «SIC 364».
  // null = fuori dai mesi in cui si guarda (dicembre-marzo): non è un dato che manca. Una lettura fallita invece sì.
  const rol = orgV ? await rolExfInScadenza().catch(() => "errore" as const) : null;
  if (rol === "errore") voceSic.push(voceMancante({ pagina: FERIE, href: "/costi/ferie", etichetta: "persone con ore da smaltire", regola: "Non si può confrontare: la lettura dei saldi non è riuscita. Riapri la pagina tra poco." }));
  else if (rol && orgV) {
    const codici = [...new Set(rol.persone.map((p) => p.codice))];
    const cfDi = new Map((await db.bustaCedolino.findMany({ where: { gruppo: "SIC", codice: { in: codici }, cf: { not: "" } }, distinct: ["codice"], select: { codice: true, cf: true } })).map((x) => [x.codice, x.cf]));
    const conOre: PersonaRaccordo[] = rol.persone.map((p) => ({ cf: cfDi.get(p.codice) ?? `codice ${p.codice}`, nome: p.nome ?? "", station: p.station }));
    const c = confrontaPersone(conOre, forza);
    const fuori = [...c.soloA, ...c.coppie.map((x) => x.a)], senzaOre = [...c.soloB, ...c.coppie.map((x) => x.b)];
    voceSic.push({ pagina: FERIE, href: "/costi/ferie", etichetta: "persone con ore da smaltire", valore: rol.totali.persone,
      regola: `Persone SIC con ROL o ex festività del ${rol.anno} ancora da godere entro il ${gm(rol.scadenza)}, dall'ultima busta di ognuno. È una parte delle persone, non un organico.`,
      pezzi: [
        pezzo("in forza oggi, senza ROL né ex festività da smaltire (già goduti o non maturati)", senzaOre, -1),
        pezzo("dipendenti GLS (il file HR dell'organico non ha GLS)", fuori.filter((p) => p.station === "GLS"), 1),
        // chi è uscito non è più in questa lista (titolare 15/12/2026): qui resta chi il file HR non ha e nessuno dà per uscito
        pezzo("con ore da smaltire nell'ultima busta, ma non trovati tra chi è in forza nel file HR", fuori.filter((p) => p.station !== "GLS"), 1, {
          causa: "Chi è uscito viene tolto da questa lista appena il file HR o la sua ultima busta dicono la data di uscita. Per queste persone la data non c'è, ma nel file HR non risultano in forza: o sono uscite senza che nessuno l'abbia scritto, o il codice fiscale è scritto diverso.",
          azione: "Controlla la persona nell'organico: se è uscita fai scrivere la data di uscita nel file HR, se lavora ancora fai correggere il codice fiscale.", href: "/personale-buste?scheda=organico",
          impatto: "Se una di queste persone è uscita, il numero di persone e il valore delle ore da smaltire sono un po' più alti del vero." }),
      ] });
  }
  blocchi.push({ id: "sic", titolo: "Persone SIC (dipendenti diretti)", periodo: orgV ? `organico HR di ${nomeMese(orgV.versione)}, in forza oggi; tracking di ${mT ? nomeMese(mT) : "—"}; buste di ${mB ? nomeMese(mB) : "—"}` : "organico HR non caricato", voci: voceSic });

  // ── STD: riferimento = contratti Amazon attivi alla data del file dell'agenzia
  if (std) {
    const r = riepilogoStd(std.contratti.filter((c) => c.cliente === "AMAZON"), std.versione, oggi);
    const attiviDs = r.filter((x) => DS_FATTURATO.includes(x.station)).reduce((a, x) => a + x.attivi, 0);
    const attiviAmazon = r.reduce((a, x) => a + x.attivi, 0);
    const altri = r.filter((x) => !DS_FATTURATO.includes(x.station) && x.attivi);
    const gls = riepilogoStd(std.contratti.filter((c) => c.cliente === "GLS"), std.versione, oggi).reduce((a, x) => a + x.attivi, 0);
    blocchi.push({
      id: "std", titolo: "Persone STD (somministrati)", periodo: `file dell'agenzia "Query STD-SL" al ${gm(std.versione)}`,
      voci: [
        { pagina: ORGANICO, href: "/personale-buste?scheda=organico#std", etichetta: "attivi Amazon", valore: attiviAmazon, riferimento: true, pezzi: [], regola: "Contratti Amazon attivi alla data del file, comprese le persone su più station o senza station. È il totale di riferimento." },
        { pagina: "Cruscotto", href: "/cruscotto", etichetta: "Persone STD", valore: attiviDs, regola: "Contratti Amazon attivi alla data del file, solo nelle 7 DS Amazon.",
          pezzi: altri.map((x) => ({ testo: x.station === "PIU_STATION" ? "su più station" : x.station === "?" ? "senza station nel file" : `in ${x.station}, fuori dalle 7 DS`, valore: -x.attivi })) },
        { pagina: "Cruscotto (sotto)", href: "/cruscotto", etichetta: "GLS", valore: gls, aParte: true, pezzi: [], regola: "Contratti GLS Bologna attivi: un'altra cosa, a parte, non sommata ad Amazon." },
      ],
    });
    // ── STD in scadenza nel mese: riferimento = Da fare e Controlli (Amazon e GLS)
    const scad = inScadenzaNelMese(std.contratti, oggi), amz = scad.filter((c) => c.cliente === "AMAZON").length;
    const finiti = scad.filter((c) => (c.dataRealeFine ?? "") < oggi).length;
    blocchi.push({
      id: "std-scadenza", titolo: "Contratti STD che scadono questo mese", periodo: `dal 1° alla fine di ${oggi.slice(5, 7)}/${oggi.slice(0, 4)}, file al ${gm(std.versione)}; ${finiti} già finiti tra il 1° e oggi, contati in tutte e due`,
      voci: [
        { pagina: "Da fare e Cosa non torna", href: "/home", etichetta: "contratti STD scadono", valore: scad.length, riferimento: true, pezzi: [], regola: "Amazon e GLS insieme. È il totale di riferimento." },
        { pagina: ORGANICO, href: "/personale-buste?scheda=organico#std", etichetta: "scadono questo mese", valore: amz, regola: "Solo contratti Amazon.", pezzi: [{ testo: "contratti GLS Bologna", valore: -(scad.length - amz) }] },
      ],
    });
  }

  // ── Mezzi: riferimento = Mezzi → Elenco dei furgoni (tutto tranne i dismessi)
  const st = new Map(stations.map((s) => [s.id, s]));
  const per = (filtro: (code: string, active: boolean) => boolean, stati: string[]): number =>
    veicoli.filter((v) => { const s = st.get(v.stationId); return s && filtro(s.code, s.active) && stati.includes(v.stato); }).reduce((a, v) => a + v._count._all, 0);
  const amazon = (code: string) => !nonAmazon.includes(code) && !(!nonAmazon.length && code.toUpperCase().startsWith("GLS"));
  const inDs = (code: string) => amazon(code) && DS_FATTURATO.includes(dsAmazon(code));
  const VIVI = ["ATTIVO", "IN_OFFICINA", "SOSTITUTIVO", "UFFICIO"], FLOTTA = ["ATTIVO", "IN_OFFICINA", "UFFICIO"];
  const tutti = () => true;
  const elenco = per(tutti, VIVI), sost = per(tutti, ["SOSTITUTIVO"]), uff = per(tutti, ["UFFICIO"]), off = per(tutti, ["IN_OFFICINA"]);
  const nonAttive = per((_c, a) => !a, FLOTTA);
  const glsFlotta = per((c, a) => a && !amazon(c), FLOTTA), amzFlotta = per((c, a) => a && amazon(c), FLOTTA);
  const fuoriDsVivi = per((c) => !inDs(c), VIVI);
  const dsUff = per(inDs, ["UFFICIO"]), dsSost = per(inDs, ["SOSTITUTIVO"]), dsOff = per(inDs, ["IN_OFFICINA"]), dsAtt = per(inDs, ["ATTIVO"]);
  // station per station, come nel Cruscotto: un sostitutivo non copre un guasto di un'altra station
  const disp = capacitaInsieme(DS_FATTURATO.map((ds) => { const di = (stato: string) => per((c) => amazon(c) && dsAmazon(c) === ds, [stato]); return { disponibili: furgoniDisponibili({ attivi: di("ATTIVO"), officina: di("IN_OFFICINA"), sostitutivi: di("SOSTITUTIVO") }), servono: null }; })).disponibili ?? 0;
  blocchi.push({
    id: "mezzi", titolo: "Mezzi", periodo: "oggi, anagrafica dei mezzi",
    voci: [
      { pagina: ELENCO, href: "/vehicles", etichetta: "Veicoli in elenco", valore: elenco, riferimento: true, pezzi: [], regola: "Tutte le station, tutto tranne i dismessi: anche sostitutivi, uffici e GLS. È il totale di riferimento." },
      { pagina: ELENCO, href: "/vehicles?stato=ATTIVO", etichetta: "Attivi", valore: per(tutti, ["ATTIVO"]), regola: "Solo lo stato «Attivo», in tutte le station (GLS compreso).",
        pezzi: [{ testo: "sostitutivi", valore: -sost }, { testo: "uffici", valore: -uff }, { testo: "in officina", valore: -off }] },
      { pagina: "Situazione per stazione", href: "/dashboard", etichetta: "Veicoli in flotta", valore: per((_c, a) => a, FLOTTA), regola: "Station attive, Amazon e GLS: in servizio, in officina e uffici. Fuori sostitutivi e dismessi.",
        pezzi: [{ testo: "sostitutivi", valore: -sost }, { testo: "mezzi in station non attive", valore: -nonAttive }] },
      { pagina: "Situazione per stazione", href: "/dashboard", etichetta: "Appalto Amazon", valore: amzFlotta, regola: "Come «Veicoli in flotta», solo le station Amazon (uffici compresi).",
        pezzi: [{ testo: "sostitutivi", valore: -sost }, { testo: "mezzi in station non attive", valore: -nonAttive }, { testo: "mezzi GLS", valore: -glsFlotta }] },
      { pagina: "Situazione per stazione", href: "/dashboard", etichetta: "Appalto GLS", valore: glsFlotta, regola: "Come «Veicoli in flotta», solo GLS.",
        pezzi: [{ testo: "sostitutivi", valore: -sost }, { testo: "mezzi in station non attive", valore: -nonAttive }, { testo: "mezzi Amazon", valore: -amzFlotta }] },
      { pagina: percorsoMenu("/telematica/mappa"), href: "/telematica/mappa", etichetta: "mezzi in flotta", valore: per(tutti, FLOTTA), regola: "Tutte le station, fuori sostitutivi e dismessi: la base della copertura della mappa.",
        pezzi: [{ testo: "sostitutivi", valore: -sost }] },
      { pagina: "Cruscotto", href: "/cruscotto", etichetta: "Furgoni Amazon", valore: disp, regola: "Furgoni per le rotte nelle 7 DS, sommati station per station: in servizio + i sostitutivi solo se coprono un mezzo in officina della stessa DS. Fuori uffici, dismessi e GLS.",
        pezzi: [
          { testo: "mezzi fuori dalle 7 DS (GLS e altre station)", valore: -fuoriDsVivi },
          { testo: "uffici nelle 7 DS", valore: -dsUff },
          { testo: "sostitutivi nelle 7 DS", valore: -dsSost },
          { testo: "in officina nelle 7 DS", valore: -dsOff },
          { testo: "sostitutivi che coprono un mezzo in officina (contano)", valore: disp - dsAtt },
        ] },
    ],
  });
  return blocchi;
}
