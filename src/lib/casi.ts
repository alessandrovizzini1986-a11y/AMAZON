import "server-only";
import { driverDnrInSalita } from "@/lib/costoPacco/dati";
import { db } from "@/lib/db";
import { ASSENZE_NON_RETRIBUITE } from "@/domain/personale/controlliBuste";
import { avvisiDaMandare, casiNuovi, chiaveCaso, titoloAvviso, type Caso, type StatoCaso } from "@/domain/casi";
import { meseScritto } from "@/lib/mesi";
import { scaduta } from "@/domain/compliance/stato";
import { datiAnomalie, datiAssenze, datiCarenza, datiForfait } from "@/lib/personale/controlliBuste";
import { datiMalattiaPagata } from "@/lib/personale/malattiaPagata";
import { righe as righeCompliance, oggiRoma } from "@/lib/compliance/dati";
import { rottePagateMenoCaricate, tariffeCaricate } from "@/lib/fatture/tariffeSotto";
import { aumentoCaricato } from "@/lib/fatture/aumento";
import { casiAumento } from "@/domain/fatture/aumento";
import { datiContestazioni } from "@/lib/gls/contestaPenali";
import { datiTessere } from "@/lib/carburante/tessere";
import { daAvviso, titoloCaso } from "@/domain/carburante/tessere";
import { inTempo } from "@/domain/gls/contestaPenali";
import { chiaveCambioTariffa, chiaveTariffa, tariffeCambiate, testoCambioTariffa } from "@/domain/fatture/tariffeSotto";


const prova = async <T,>(f: () => Promise<T>, vuoto: T): Promise<T> => { try { return await f(); } catch { return vuoto; } };

/** Le tessere del gasolio con un segnale negli ultimi due mesi del file di Q8. */
const casiDelleTessere = async (): Promise<Caso[]> => ((await datiTessere())?.recenti ?? []).filter(daAvviso).map((c): Caso => ({ controllo: "TESSERA", chiave: c.chiave, titolo: titoloCaso(c), href: "/carburante-telepass/tessere" }));

/** I casi che i controlli trovano oggi, con una chiave stabile. I conti li fanno le sezioni di ogni controllo. */
export async function casiAttuali(anno = Number(oggiRoma().slice(0, 4)), { soloAnno = false } = {}): Promise<Caso[]> {
  const oggi = oggiRoma(), b = `/personale-buste/controlli?station=tutte&anno=${anno}&vista=`;
  const [carenza, forfait, assenze, anomalie, compliance, dnr, tariffe, cambi, penali, aumento, tessere, malattia] = await Promise.all([
    prova(() => datiCarenza(anno), []),
    prova(() => datiForfait(anno).then((f) => f.conErrore), []), prova(() => datiAssenze(anno), []),
    prova(() => datiAnomalie(anno), { netto: [], cessati: [], trasferte: [] }), prova(() => righeCompliance({ anno }), []),
    // DNR e tariffe non dipendono dall'anno guardato: nel giro sull'anno prima non si rifanno (soloAnno)
    soloAnno ? null : prova(() => driverDnrInSalita(), null), soloAnno ? [] : prova(() => rottePagateMenoCaricate(anno - 1), []),
    soloAnno ? [] : prova(() => tariffeCaricate(anno - 1).then(tariffeCambiate), []),
    soloAnno ? [] : prova(() => datiContestazioni().then((d) => inTempo(d.xs, oggi).si), []),
    soloAnno ? [] : prova(() => aumentoCaricato().then(casiAumento), []),
    soloAnno ? [] : prova(casiDelleTessere, []),
    prova(() => datiMalattiaPagata(anno).then((d) => d?.casi ?? []), []),
  ]);
  return [
    ...forfait.map((x): Caso => ({ controllo: "FORFAIT", chiave: chiaveCaso.forfait(x), titolo: `${x.nome} (${x.station}), busta di ${meseScritto(x.mese)}`, href: b + "forfait" })),
    ...assenze.filter((x) => x.segnale).map((x): Caso => ({ controllo: "ASSENZE", chiave: chiaveCaso.assenza(x, anno), titolo: `${x.nome} (${x.station}): ${ASSENZE_NON_RETRIBUITE[x.famiglia].nome.toLowerCase()}, ${x.segnale}`, href: b + "assenze" })),
    ...anomalie.netto.map((x): Caso => ({ controllo: "NETTO", chiave: chiaveCaso.busta(x), titolo: `${x.nome} (${x.station}), busta di ${meseScritto(x.mese)}`, href: b + "anomalie" })),
    ...anomalie.cessati.map((x): Caso => ({ controllo: "CESSATI", chiave: chiaveCaso.busta(x), titolo: `${x.nome} (${x.station}), busta di ${meseScritto(x.mese)}`, href: b + "anomalie" })),
    ...anomalie.trasferte.map((x): Caso => ({ controllo: "TRASFERTE", chiave: chiaveCaso.busta(x), titolo: `${x.nome} (${x.station}), busta di ${meseScritto(x.mese)}`, href: b + "anomalie" })),
    ...carenza.filter((x) => x.segnale).map((x): Caso => ({ controllo: "CARENZA", chiave: chiaveCaso.carenza(x, anno), titolo: `${x.nome} (${x.station}): carenza pagata più della regola dove la riduzione è applicata`, href: b + "carenza" })),
    ...malattia.map((x): Caso => ({ controllo: "MALATTIA_LAVORATA", chiave: chiaveCaso.busta({ ...x, gruppo: "SIC" }), titolo: `${x.nome} (${x.station}): ${x.giorni.length === 1 ? "1 giorno" : `${x.giorni.length} giorni`} di malattia di ${meseScritto(x.meseLavoro)} ${x.giorni.length === 1 ? "pagato come lavorato" : "pagati come lavorati"}`, href: b + "malattia" })),
    ...compliance.filter((r) => scaduta(r, r.workflow, oggi)).map((r): Caso => ({ controllo: "COMPLIANCE", chiave: r.id, titolo: `${r.entita} ${r.area} · ${meseScritto(`${r.anno}-${String(r.mese).padStart(2, "0")}`)} · ${r.folder}`, href: "/compliance" })),
    ...(dnr?.driver ?? []).map((x): Caso => ({ controllo: "DNR", chiave: chiaveCaso.dnr(x, dnr!.fine), titolo: `${x.nome} (${x.stazione}): ${x.dnrRecenti} pacchi non ricevuti (DNR), ${x.perMilleRecente.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} ogni mille`, href: "/costo-pacco/driver" })),
    // rotte pagate meno della tariffa: non dipendono dall'anno guardato, uguali nei due giri (registraCasi toglie i doppioni)
    ...tariffe.filter((x) => x.daRecuperare > 0).map((x): Caso => ({ controllo: "TARIFFE", chiave: chiaveTariffa(x), titolo: `${x.ds}, ${x.numero}: ${x.rotte} × ${x.descrizione} a ${x.pagato.toLocaleString("it-IT", { minimumFractionDigits: 2, useGrouping: "always" })} € invece di ${x.giusto.toLocaleString("it-IT", { minimumFractionDigits: 2, useGrouping: "always" })} € (${x.dal.split("-").reverse().join("/")}–${x.al.split("-").reverse().join("/")})`, href: "/fatture-amazon/contestare" })),
    // tariffe cambiate (aumenti attesi dall'anno nuovo): un avviso per voce e prezzo nuovo
    ...cambi.map((x): Caso => ({ controllo: "TARIFFA_NUOVA", chiave: chiaveCambioTariffa(x), titolo: testoCambioTariffa(x), href: "/fatture-amazon/tariffe" })),
    // la chiave non ha la cifra: con le fatture dopo può cambiare, il caso resta quello
    ...aumento.map((x): Caso => ({ controllo: "AUMENTO", chiave: x.chiave, titolo: `${x.ds}: mancano ${x.euro.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" })} € sull'aumento (${x.cosa})`, href: "/fatture-amazon/tariffe#aumento" })),
    ...tessere,
    ...penali.map((x): Caso => ({ controllo: "PENALE_GLS", chiave: x.id, titolo: `${x.numero}: ${x.titolo}`, href: "/costi/gls/mandati/contesta" })),
  ];
}

/** Lo stato salvato dei casi (gestito, nota, quando è comparso). */
export const statiCasi = (): Promise<StatoCaso[]> => prova(() => db.controlloCaso.findMany(), []);

/**
 * Registra i casi comparsi dall'ultima volta e avvisa il titolare per i controlli gravi (campanella e telefono), una
 * volta sola per caso.
 * La gira il lavoro notturno. Al primo giro di un controllo i casi si registrano in silenzio.
 */
export async function registraCasi(): Promise<{ nuovi: number; avvisi: number }> {
  // anche l'anno prima: le buste di dicembre arrivano a gennaio e i documenti Compliance dell'anno prima scadono dopo
  const anno = Number(oggiRoma().slice(0, 4));
  const [ora, prima, salvati] = await Promise.all([casiAttuali(anno), casiAttuali(anno - 1, { soloAnno: true }), db.controlloCaso.findMany()]);
  const visti = new Set<string>();
  const attuali = [...ora, ...prima].filter((c) => { const k = `${c.controllo}|${c.chiave}`; return visti.has(k) ? false : (visti.add(k), true); });
  return registra(attuali, salvati);
}

/** Subito dopo il file di Q8, senza aspettare la notte (titolare 29/12/2026): solo le tessere del gasolio. */
export async function registraTessere(): Promise<{ nuovi: number; avvisi: number }> {
  const [attuali, salvati] = await Promise.all([casiDelleTessere(), db.controlloCaso.findMany({ where: { controllo: "TESSERA" } })]);
  return registra(attuali, salvati);
}

async function registra(attuali: Caso[], salvati: StatoCaso[]): Promise<{ nuovi: number; avvisi: number }> {
  const nuovi = casiNuovi(attuali, salvati);
  if (!nuovi.length) return { nuovi: 0, avvisi: 0 };
  const daAvvisare = avvisiDaMandare(nuovi, salvati);
  await db.controlloCaso.createMany({ data: nuovi.map((c) => ({ controllo: c.controllo, chiave: c.chiave, titolo: c.titolo.slice(0, 200) })), skipDuplicates: true });
  if (!daAvvisare.length) return { nuovi: nuovi.length, avvisi: 0 };
  const capi = await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } });
  const dati = daAvvisare.flatMap((a) => capi.map((c) => ({
    userId: c.id, titolo: titoloAvviso(a.controllo, a.casi.length),
    testo: a.casi.slice(0, 5).map((x) => x.titolo).join(" · ") + (a.casi.length > 5 ? ` · e altri ${a.casi.length - 5}` : ""), href: a.casi[0].href, etichetta: "Vedi i casi", creataDa: "Controlli del sito",
  })));
  await db.notificaUtente.createMany({ data: dati });
  // anche sul telefono (titolare 11/12/2026: «sì» agli avvisi delle fatture da contestare sul telefono), un avviso per controllo
  const { inviaPush } = await import("@/lib/push");
  for (const a of daAvvisare) {
    await inviaPush(capi.map((c) => c.id), {
      titolo: titoloAvviso(a.controllo, a.casi.length),
      testo: a.casi.slice(0, 3).map((x) => x.titolo).join(" · "), url: a.casi[0].href, tag: `caso-${a.controllo}`,
    }).catch(() => 0);
  }
  return { nuovi: nuovi.length, avvisi: dati.length };
}
