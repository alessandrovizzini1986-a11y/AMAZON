import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { feriePerStation, fineAnno, orePerStation, ultimiRatei, type Gruppo, type TipoAddebito, type OrePersona, type RateiCompleti } from "@/domain/personale/buste";
import { BusteClient, type SchedaBuste, type DatiBuste } from "./BusteClient";
import { Incroci } from "./Incroci";
import { Confronto } from "./Confronto";
import { datiConfronto, stimeSaldi } from "@/lib/personale/confronto";
import { rateiFerie, valoriAssenze } from "@/lib/personale/ratei";
import { incrociOrganico } from "@/lib/personale/organico";
import { ultimaQueryStd } from "@/lib/personale/std";
import { Somministrati } from "./Somministrati";
import { RolExf } from "./RolExf";
import { rolExfInScadenza } from "@/lib/personale/rolExf";

export const dynamic = "force-dynamic";

/** Le schede: [indirizzo, nome, cosa c'è]. Ognuna legge solo i suoi dati. */
const SCHEDE = [
  ["costo", "Costo", "quanto costa il personale, per station e mese"],
  ["voci", "Voci variabili", "straordinari, trasferte, malattia: voce per voce"],
  ["ore", "Ore e straordinari", "ore in più pagate e chi ne fa di più"],
  ["ferie", "Ferie e permessi", "saldi di ferie, ROL ed ex festività e proiezione a fine anno"],
  ["multe", "Multe e danni", "addebiti trattenuti in busta"],
  ["organico", "Organico e somministrati", "controlli incrociati e contratti STD"],
  ["tracking", "Tracking contro buste", "ore scritte dalla station contro ore pagate"],
] as const;
const SOLO_AMAZON = ["tracking"];
const SCHEDA_CLIENT: Record<string, SchedaBuste | undefined> = { costo: "COSTO", voci: "VOCI", ore: "ORE", ferie: "FERIE", multe: "MULTE" };
const BUSTE = "le buste paga caricate ogni mese (LUL)";
const GUIDE: Record<string, { cosa: string; da: string; come: string; perche: string }> = {
  costo: { cosa: "Il costo del personale per station e per mese della busta, con il costo per persona e per rotta.", da: BUSTE, come: "SIC: costo azienda stimato = (lordo di competenza + quota TFR) × coefficiente dei contributi + rateo di ferie e permessi. STD: lordo in busta.", perche: "Per vedere quanto costa ogni station prima che arrivi il consuntivo." },
  voci: { cosa: "Le voci della busta sommate per categoria e per mese: straordinari, trasferte, malattia, premi.", da: BUSTE, come: "Somma degli importi lordi per categoria; tocca una voce per il dettaglio.", perche: "Per capire quale voce fa salire il costo di un mese." },
  ore: { cosa: "Le ore di straordinario e supplementare pagate, per station e per persona.", da: BUSTE + " e il calendario del LUL", come: "Ore pagate in più e, tra parentesi, la quota sulle ore lavorate del mese.", perche: "Per vedere dove gli straordinari sono strutturali e chi ne fa di più." },
  ferie: { cosa: "I saldi di ferie, ROL ed ex festività per station e per persona, con la proiezione al 31/12.", da: BUSTE + ", aggiornate con il tracking del mese non ancora in busta", come: "Saldo = residuo dell'anno prima + maturato − goduto. La stima toglie il goduto scritto nel tracking; quando arriva la busta dopo vale la busta.", perche: "Le ferie non godute sono un debito: qui vedi quanto vale e chi ne ha di più." },
  multe: { cosa: "Multe stradali, danni e provvedimenti disciplinari trattenuti in busta, per station e per persona.", da: BUSTE, come: "Somma delle trattenute per tipo; un importo negativo è una restituzione.", perche: "Per vedere chi accumula addebiti e quanto è stato recuperato." },
  organico: { cosa: "Gli incroci tra organico, telefoni e contratti, e l'elenco dei somministrati con le scadenze.", da: "l'organico HR, il file dell'agenzia \"Query STD-SL\" e l'anagrafica dei costi", come: "Confronto persona per persona tra i file.", perche: "Per trovare usciti con il telefono ancora assegnato, contratti in scadenza e anagrafiche non aggiornate." },
  tracking: { cosa: "Le ore che la station ha scritto nel tracking contro quelle pagate in busta, persona per persona.", da: "Presenze → Fine mese e le buste", come: "Confronto voce per voce; differenze sotto un quarto d'ora non contano.", perche: "Ore diverse vogliono dire paga sbagliata o saldi di ferie che scendono dalla parte sbagliata." },
};

export default async function PersonaleBustePage({ searchParams }: { searchParams: Promise<{ cliente?: string; confronto?: string; scheda?: string }> }) {
  await requireSuperAdmin();
  const q = await searchParams;
  const gls = q.cliente === "gls", dove = gls ? "GLS" : { not: "GLS" };
  // una scheda per indirizzo: si leggono solo i dati della scheda aperta (la pagina intera pesava più di 3 MB)
  const scheda = SCHEDE.some(([id]) => id === q.scheda) && !(gls && SOLO_AMAZON.includes(q.scheda!)) ? q.scheda! : "costo";
  const serve = (...ids: string[]) => ids.includes(scheda);
  const niente = <T,>() => Promise.resolve([] as T[]);
  const [tot, voci, ore, ratei, rotte, addebiti] = await Promise.all([
    db.personaleBustaMese.findMany({ where: { station: dove }, orderBy: [{ mese: "asc" }, { station: "asc" }] }),
    serve("costo", "voci", "ore") ? db.personaleBustaVoce.findMany({ where: { station: dove } }) : niente<Awaited<ReturnType<typeof db.personaleBustaVoce.findMany>>[number]>(),
    serve("ore") ? db.personaleOrePersona.findMany({ where: { station: dove }, select: { mese: true, station: true, gruppo: true, codice: true, nome: true, qualifica: true, oreLav: true, ggLav: true, oreStr: true, oreMagg: true } }) : niente<OrePersona>(),
    serve("ferie") ? db.personaleRateiPersona.findMany({ where: { station: dove } }) : niente<Awaited<ReturnType<typeof db.personaleRateiPersona.findMany>>[number]>(),
    serve("costo") ? db.personaleMese.findMany({ where: { station: dove }, select: { mese: true, station: true, gruppo: true, rotte: true } }) : niente<{ mese: string; station: string; gruppo: string; rotte: number | null }>(),
    serve("multe") ? db.personaleAddebito.findMany({ where: { station: dove }, orderBy: { mese: "asc" } }) : niente<Awaited<ReturnType<typeof db.personaleAddebito.findMany>>[number]>(),
  ]);
  const [rolExf, incroci, std, confronto] = await Promise.all([
    serve("ferie") ? rolExfInScadenza() : null,
    serve("organico") && !gls ? incrociOrganico() : null,
    serve("organico") ? ultimaQueryStd() : null,
    serve("tracking") && !gls ? datiConfronto(q.confronto) : null,
  ]);
  const o = ore as OrePersona[];
  const r = ratei.map((x) => ({ ...x, gruppo: x.gruppo as Gruppo, ferieUnita: x.ferieUnita as "GG" | "ORE" })) as RateiCompleti[];
  const ultime = ultimiRatei(r);
  const stime = serve("ferie") ? await stimeSaldi(ultime) : {};
  const rateiF = gls || !serve("costo") ? [] : await rateiFerie();
  const valori = gls || !serve("ferie") ? {} : await valoriAssenze(ultime);
  const dati: DatiBuste = {
    totali: tot.map((t) => ({ ...t, gruppo: t.gruppo as Gruppo })),
    voci: voci.map((v) => ({ ...v, gruppo: v.gruppo as Gruppo })),
    oreStation: orePerStation(o),
    oreStr: o.filter((x) => x.oreStr > 0).map((x) => ({ mese: x.mese, station: x.station, gruppo: x.gruppo, codice: x.codice, nome: x.nome, oreLav: x.oreLav, oreStr: x.oreStr })),
    ferieStation: feriePerStation(r),
    stime, rateiFerie: rateiF, fineAnno: fineAnno(r, ultime, stime), valoriAssenze: valori,
    ferieUltime: ultime.map((x) => ({ mese: x.mese, station: x.station, gruppo: x.gruppo, codice: x.codice, nome: x.nome, qualifica: x.qualifica, ferieUnita: x.ferieUnita, ferieSaldo: x.ferieSaldo, ferieMatur: x.ferieMatur, ferieGoduto: x.ferieGoduto, rolSaldo: x.rolSaldo, exfestSaldo: x.exfestSaldo })),
    addebiti: addebiti.map((a) => ({ mese: a.mese, station: a.station, gruppo: a.gruppo as Gruppo, codice: a.codice, nome: a.nome, tipo: a.tipo as TipoAddebito, voce: a.voce, importo: a.importo })),
    rotte: rotte.filter((x) => x.rotte !== null).map((x) => ({ mese: x.mese, station: x.station, gruppo: x.gruppo as Gruppo, rotte: x.rotte! })),
  };
  const url = (p: Record<string, string>) => `/personale-buste?${new URLSearchParams({ scheda, ...(gls ? { cliente: "gls" } : {}), ...p })}`;
  const pill = (attivo: boolean) => `inline-flex min-h-10 items-center rounded-full border px-4 py-1 text-sm font-semibold ${attivo ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const attiva = SCHEDE.find(([id]) => id === scheda)!;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Persone" title={gls ? "Buste paga · GLS" : "Buste paga · Amazon"} subtitle={(gls ? "Autisti GLS. " : "SIC e STD per station. ") + "Costo, voci variabili, ore e straordinari, ferie residue: tutto letto dalle buste paga, mese per mese. La vedi solo tu."} />
      <nav aria-label="Schede di Buste paga" className="flex flex-col gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link className={gls ? "btn-secondary" : "btn-primary"} href={`/personale-buste?scheda=${SOLO_AMAZON.includes(scheda) ? "costo" : scheda}`}>Amazon</Link>
          <Link className={gls ? "btn-primary" : "btn-secondary"} href={`/personale-buste?cliente=gls&scheda=${SOLO_AMAZON.includes(scheda) ? "costo" : scheda}`}>GLS</Link>
          <a className="btn-secondary ml-auto" href={`/api/personale/buste${gls ? "?cliente=gls" : ""}`}>Scarica Excel</a>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SCHEDE.filter(([id]) => !(gls && SOLO_AMAZON.includes(id))).map(([id, nome, descr]) => <Link key={id} href={url({ scheda: id })} title={descr} aria-current={scheda === id ? "page" : undefined} className={pill(scheda === id)}>{nome}</Link>)}
        </div>
      </nav>
      <h2 className="text-[22px] font-bold">{attiva[1]} <span className="text-base font-normal text-ink-muted">· {attiva[2]}</span><Guida {...GUIDE[scheda]} /></h2>
      {scheda === "ferie" && rolExf && <RolExf d={rolExf} gls={gls} />}
      {scheda === "organico" && incroci && <Incroci d={incroci} />}
      {scheda === "organico" && <Somministrati key={gls ? "std-gls" : "std"} dati={std} gls={gls} oggi={new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })} />}
      {scheda === "tracking" && confronto && <Confronto d={confronto} />}
      {SCHEDA_CLIENT[scheda] && (tot.length === 0 ? <p className="card p-4 text-sm text-slate-600">Non ci sono ancora buste caricate.</p> : <BusteClient key={`${gls ? "gls" : "amazon"}-${scheda}`} dati={dati} gls={gls} scheda={SCHEDA_CLIENT[scheda]} />)}
      <p className="text-sm text-ink-muted print:hidden">Cerchi altro? <Link className="text-brand underline" href="/personale-buste/controlli?vista=forfait">Controlli sulle buste</Link> · <Link className="text-brand underline" href="/personale-buste/archivio?vista=persone">Archivio buste</Link> · <Link className="text-brand underline" href="/personale-buste/archivio?vista=recap">Persone per mese</Link> · <Link className="text-brand underline" href="/personale-buste/anagrafica">Anagrafica HR completa</Link></p>
    </div>
  );
}
