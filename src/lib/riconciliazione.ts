import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { inForzaAl } from "@/domain/personale/organico";
import { inScadenzaNelMese, riepilogoStd } from "@/domain/personale/std";
import { recapBuste } from "@/domain/personale/recapBuste";
import { furgoniDisponibili } from "@/domain/flotta/stati";
import { ultimaQueryStd } from "@/lib/personale/std";
import { righeRecapBuste } from "@/lib/personale/archivioBuste";

/**
 * Totali a confronto (review del 15/12/2026: «SIC 388/393/394, STD 555/556, mezzi 711/713/816/818, STD in scadenza 326
 * contro 340»). Le pagine contano cose diverse; qui ogni totale si rifà con la regola della sua pagina, dagli stessi dati,
 * e la differenza tra l'uno e l'altro ha un nome. Nessun conto nuovo: le stesse funzioni delle pagine.
 */
export type Voce = { pagina: string; href: string; etichetta: string; valore: number | null; regola: string };
export type Differenza = { testo: string; valore: number };
export type Blocco = { titolo: string; periodo: string; voci: Voce[]; differenze: Differenza[] };

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const gm = (d: string) => d.split("-").reverse().join("/");

export async function totaliAConfronto(): Promise<Blocco[]> {
  const oggi = oggiRoma(), adesso = new Date(), mezzanotte = new Date(`${oggi}T00:00:00Z`);
  const [orgV, std, recap, veicoli, stations, nonAmazon] = await Promise.all([
    db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }),
    ultimaQueryStd().catch(() => null),
    righeRecapBuste().catch(() => []),
    db.vehicle.groupBy({ by: ["stationId", "stato"], _count: { _all: true } }),
    db.station.findMany({ select: { id: true, code: true, active: true } }),
    getConfigStringArray("appalto.nonAmazon.stationCodes").catch(() => [] as string[]),
  ]);
  const blocchi: Blocco[] = [];

  // ── SIC
  const org = orgV ? await db.organicoPersona.findMany({ where: { versione: orgV.versione }, select: { station: true, dataCessazione: true } }) : [];
  const forzaCrusc = org.filter((p) => inForzaAl(p, mezzanotte) && DS_FATTURATO.includes(dsAmazon(p.station))).length;
  const forzaTutte = org.filter((p) => inForzaAl(p, adesso));
  const fuoriDs = new Map<string, number>();
  for (const p of forzaTutte) if (!DS_FATTURATO.includes(dsAmazon(p.station))) fuoriDs.set(p.station || "senza station", (fuoriDs.get(p.station || "senza station") ?? 0) + 1);
  const rs = recapBuste(recap, "SIC", DS_FATTURATO), mB = rs.mesi.at(-1);
  const busteTot = mB ? rs.totali[mB].teste : null;
  const busteDs = mB ? rs.stations.filter((s) => DS_FATTURATO.includes(s)).reduce((a, s) => a + rs.celle[s][mB].teste, 0) : null;
  const uscitiB = mB ? rs.totali[mB].usciti : null, entratiB = mB ? rs.totali[mB].entrati : null;
  // persone SIC nel tracking dell'ultimo mese salvato (Presenze → Fine mese)
  const mT = (await db.trackingPersonaMese.findFirst({ where: { gruppo: "SIC" }, orderBy: { mese: "desc" }, select: { mese: true } }))?.mese ?? null;
  const tracking = mT ? (await db.trackingPersonaMese.groupBy({ by: ["chiave"], where: { gruppo: "SIC", mese: mT } })).length : null;
  blocchi.push({
    titolo: "Persone SIC (dipendenti diretti)", periodo: orgV ? `organico HR di ${orgV.versione.split("-").reverse().join("/")}, in forza oggi; buste di ${mB ? mB.split("-").reverse().join("/") : "—"}` : "organico HR non caricato",
    voci: [
      { pagina: "Cruscotto", href: "/cruscotto", etichetta: "Persone SIC", valore: orgV ? forzaCrusc : null, regola: "In forza oggi nell'ultimo file HR, solo nelle 7 DS Amazon (DLZ3 con DLZ2, DVN5 e DVN6 con DVN1)." },
      { pagina: "Buste paga → Organico", href: "/personale-buste?scheda=organico", etichetta: "dipendenti SIC in forza", valore: orgV ? forzaTutte.length : null, regola: "In forza oggi nell'ultimo file HR, in tutte le station del file (anche fuori dalle 7 DS)." },
      { pagina: "Buste paga → Tracking", href: "/personale-buste?scheda=tracking", etichetta: `nel tracking di ${mT ? mT.split("-").reverse().join("/") : "—"}`, valore: tracking, regola: "Persone SIC con le ore scritte dalle station nel tracking del mese (Presenze → Fine mese): chi ha lavorato almeno un giorno nel mese, anche se poi è uscito." },
      { pagina: "Archivio buste → Recap", href: "/personale-buste/archivio?vista=recap", etichetta: `con una busta a ${mB ? mB.split("-").reverse().join("/") : "—"}`, valore: busteTot, regola: "Persone con un cedolino nell'ultimo mese in archivio, tutte le station, GLS compreso. È un mese passato, non oggi." },
    ],
    differenze: [
      ...[...fuoriDs].map(([s, n]) => ({ testo: `in forza in ${s}, fuori dalle 7 DS (contano in Organico, non nel Cruscotto)`, valore: n })),
      ...(busteTot !== null && busteDs !== null && busteTot !== busteDs ? [{ testo: `buste fuori dalle 7 DS (GLS e altre) nel recap`, valore: busteTot - busteDs }] : []),
      ...(uscitiB ? [{ testo: `usciti nel mese della busta: hanno l'ultima busta ma oggi non sono più in forza`, valore: uscitiB }] : []),
      ...(entratiB ? [{ testo: "assunti nel mese della busta (contano in tutte e due se ancora in forza)", valore: entratiB }] : []),
    ],
  });

  // ── STD
  if (std) {
    const r = riepilogoStd(std.contratti.filter((c) => c.cliente === "AMAZON"), std.versione, oggi);
    const attiviDs = r.filter((x) => DS_FATTURATO.includes(x.station)).reduce((a, x) => a + x.attivi, 0);
    const attiviAmazon = r.reduce((a, x) => a + x.attivi, 0);
    const altri = r.filter((x) => !DS_FATTURATO.includes(x.station) && x.attivi);
    const gls = riepilogoStd(std.contratti.filter((c) => c.cliente === "GLS"), std.versione, oggi).reduce((a, x) => a + x.attivi, 0);
    blocchi.push({
      titolo: "Persone STD (somministrati)", periodo: `file dell'agenzia "Query STD-SL" al ${gm(std.versione)}`,
      voci: [
        { pagina: "Cruscotto", href: "/cruscotto", etichetta: "Persone STD", valore: attiviDs, regola: "Contratti Amazon attivi alla data del file, solo nelle 7 DS Amazon." },
        { pagina: "Buste paga → Somministrati", href: "/personale-buste?scheda=organico#std", etichetta: "attivi Amazon", valore: attiviAmazon, regola: "Contratti Amazon attivi alla data del file, comprese le persone su più station o senza station." },
        { pagina: "Cruscotto (sotto)", href: "/cruscotto", etichetta: "GLS", valore: gls, regola: "Contratti GLS Bologna attivi: a parte, non sommati ad Amazon." },
      ],
      differenze: altri.map((x) => ({ testo: `${x.station === "PIU_STATION" ? "su più station" : x.station === "?" ? "senza station nel file" : x.station}: contano in Somministrati, non nel Cruscotto`, valore: x.attivi })),
    });
    // ── STD in scadenza nel mese
    const scad = inScadenzaNelMese(std.contratti, oggi), amz = scad.filter((c) => c.cliente === "AMAZON").length;
    const finiti = scad.filter((c) => (c.dataRealeFine ?? "") < oggi).length;
    blocchi.push({
      titolo: "Contratti STD che scadono questo mese", periodo: `dal 1° alla fine di ${oggi.slice(5, 7)}/${oggi.slice(0, 4)}, file al ${gm(std.versione)}`,
      voci: [
        { pagina: "Buste paga → Somministrati", href: "/personale-buste?scheda=organico#std", etichetta: "scadono questo mese", valore: amz, regola: "Solo contratti Amazon." },
        { pagina: "Da fare e Controlli", href: "/home", etichetta: "contratti STD scadono", valore: scad.length, regola: "Amazon e GLS insieme." },
      ],
      differenze: [{ testo: "contratti GLS Bologna (in Da fare e Controlli, non in Somministrati)", valore: scad.length - amz }, { testo: "di cui già finiti tra il 1° e oggi (contano in tutti e due)", valore: finiti }],
    });
  }

  // ── Mezzi
  const st = new Map(stations.map((s) => [s.id, s]));
  type Conti = Record<string, number>;
  const per = (filtro: (code: string, active: boolean) => boolean, stati: string[]): number =>
    veicoli.filter((v) => { const s = st.get(v.stationId); return s && filtro(s.code, s.active) && stati.includes(v.stato); }).reduce((a, v) => a + v._count._all, 0);
  const amazon = (code: string) => !nonAmazon.includes(code) && !(!nonAmazon.length && code.toUpperCase().startsWith("GLS"));
  const inDs = (code: string) => amazon(code) && DS_FATTURATO.includes(dsAmazon(code));
  const conta = (f: (code: string, active: boolean) => boolean): Conti => Object.fromEntries(["ATTIVO", "IN_OFFICINA", "SOSTITUTIVO", "UFFICIO", "DISMESSO"].map((s) => [s, per(f, [s])]));
  const cDs = conta((c) => inDs(c)), cTutte = conta(() => true), cAttive = conta((_c, a) => a);
  const disp = furgoniDisponibili({ attivi: cDs.ATTIVO, officina: cDs.IN_OFFICINA, sostitutivi: cDs.SOSTITUTIVO });
  const flottaSit = cAttive.ATTIVO + cAttive.IN_OFFICINA + cAttive.UFFICIO;
  const cAttAmz = conta((c, a) => a && amazon(c));
  const flottaSitAmz = cAttAmz.ATTIVO + cAttAmz.IN_OFFICINA + cAttAmz.UFFICIO;
  const elenco = cTutte.ATTIVO + cTutte.IN_OFFICINA + cTutte.SOSTITUTIVO + cTutte.UFFICIO;
  blocchi.push({
    titolo: "Mezzi", periodo: "oggi, anagrafica dei mezzi",
    voci: [
      { pagina: "Cruscotto", href: "/cruscotto", etichetta: "Furgoni Amazon", valore: disp, regola: "Furgoni per le rotte nelle 7 DS: in servizio + i sostitutivi solo se coprono un mezzo in officina. Fuori uffici, dismessi e GLS." },
      { pagina: "Situazione per stazione", href: "/dashboard", etichetta: "Veicoli in flotta", valore: flottaSit, regola: "Station attive, Amazon e GLS: in servizio, in officina e uffici. Fuori sostitutivi e dismessi." },
      { pagina: "Situazione per stazione", href: "/dashboard", etichetta: "Appalto Amazon", valore: flottaSitAmz, regola: "Come «Veicoli in flotta», solo le station Amazon (uffici compresi)." },
      { pagina: "Situazione per stazione", href: "/dashboard", etichetta: "Appalto GLS", valore: flottaSit - flottaSitAmz, regola: "Come «Veicoli in flotta», solo GLS." },
      { pagina: "Mezzi → Elenco", href: "/vehicles", etichetta: "Veicoli in elenco", valore: elenco, regola: "Tutte le station, tutto tranne i dismessi: anche sostitutivi e uffici." },
    ],
    differenze: [
      { testo: "in servizio nelle 7 DS", valore: cDs.ATTIVO },
      { testo: "in officina nelle 7 DS (nel Cruscotto contano solo se coperti da un sostitutivo)", valore: cDs.IN_OFFICINA },
      { testo: "sostitutivi nelle 7 DS (nel Cruscotto contano fino al numero di quelli in officina)", valore: cDs.SOSTITUTIVO },
      { testo: "uffici (tutte le station)", valore: cTutte.UFFICIO },
      { testo: "mezzi GLS e di altre station fuori dalle 7 DS (non dismessi)", valore: elenco - (cDs.ATTIVO + cDs.IN_OFFICINA + cDs.SOSTITUTIVO + conta((c) => inDs(c)).UFFICIO) },
      { testo: "sostitutivi in tutte le station (in Elenco sì, in Situazione no)", valore: cTutte.SOSTITUTIVO },
      { testo: "mezzi in station non attive (in Elenco sì, in Situazione no)", valore: elenco - (cAttive.ATTIVO + cAttive.IN_OFFICINA + cAttive.SOSTITUTIVO + cAttive.UFFICIO) },
    ],
  });
  return blocchi;
}
