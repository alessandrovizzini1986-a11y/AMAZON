import { ricaviPerDsMese } from "@/lib/fatture/ricaviMese";
import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { costo, feriePerStation, fineAnno, orePerStation, ultimiRatei, type Gruppo, type TipoAddebito, type OrePersona, type RateiCompleti, type RateiPersona, type VoceMese } from "@/domain/personale/buste";
import { COLONNE_FINE_ANNO, conChiave, fineAnnoInRighe, impacca } from "./pacco";
import type { ContrattoStd } from "@/domain/personale/std";
import { Tabs } from "../fatture-amazon/Tabs";
import { DopoLeBuste } from "./DopoLeBuste";
import { BusteClient, type SchedaBuste, type DatiBuste } from "./BusteClient";
import { Incroci } from "./Incroci";
import { Confronto } from "./Confronto";
import { ConfrontoAdecco } from "./ConfrontoAdecco";
import { datiOreAdecco } from "@/lib/personale/oreAdecco";
import { datiConfronto, stimeSaldi } from "@/lib/personale/confronto";
import { rateiFerie, valoriAssenze } from "@/lib/personale/ratei";
import { incrociOrganico } from "@/lib/personale/organico";
import { ultimaQueryStd } from "@/lib/personale/std";
import { Somministrati } from "./Somministrati";
import { RolExf } from "./RolExf";
import { rolExfInScadenza } from "@/lib/personale/rolExf";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { costoPersonaleAmazon } from "@/lib/costi/personaleMese";
import { oggiRoma } from "@/lib/compliance/dati";

export const dynamic = "force-dynamic";
// la riga «Dopo le buste» usa i controlli tenuti in memoria: se vanno rifatti possono volerci parecchi secondi (la pagina intanto si vede)
export const maxDuration = 60;

/** Le schede: [indirizzo, nome, cosa c'è]. Ognuna legge solo i suoi dati. */
const SCHEDE = [
  ["costo", "Costo", "quanto costano le persone, station per station"],
  ["voci", "Voci variabili", "straordinari, trasferte, malattia: voce per voce"],
  ["ore", "Ore e straordinari", "ore in più pagate e chi ne fa di più"],
  ["ferie", "Ferie e permessi", "saldi di ferie, ROL ed ex festività e proiezione a fine anno"],
  ["multe", "Multe e danni", "quello che si è tolto dalla busta"],
  ["organico", "Organico e somministrati", "chi c'è, chi esce e i contratti dell'agenzia"],
  ["tracking", "Tracking contro buste", "ore scritte dalla station e ore pagate"],
] as const;
const SOLO_AMAZON = ["tracking"];
const SCHEDA_CLIENT: Record<string, SchedaBuste | undefined> = { costo: "COSTO", voci: "VOCI", ore: "ORE", ferie: "FERIE", multe: "MULTE" };
const BUSTE = "le buste paga caricate ogni mese (LUL)";
const GUIDE: Record<string, { cosa: string; da: string; come: string; perche: string }> = {
  costo: { cosa: "Il costo del personale per station e per mese. Per i dipendenti Amazon in testa c'è il costo del Conto economico e sotto la stima fatta dalle buste, con il costo per persona e per giornata.", da: BUSTE + " e, per i dipendenti Amazon, il conto economico", come: "Dipendenti: costo azienda stimato = (lordo di competenza + quota TFR) × coefficiente dei contributi + rateo di ferie e permessi. Somministrati: lordo in busta. In piccolo, il peso sul fatturato Amazon della stessa station e dello stesso mese; per GLS, senza fattura, la quota sul costo totale.", perche: "Per sapere quanto costa ogni station e di cosa è fatto il costo, anche prima che arrivi il costo vero." },
  voci: { cosa: "Le voci della busta sommate per categoria e per mese: straordinari, trasferte, malattia, premi.", da: BUSTE, come: "Somma degli importi lordi per categoria; tocca una voce per il dettaglio.", perche: "Per capire quale voce fa salire il costo di un mese." },
  ore: { cosa: "Le ore di straordinario e supplementare pagate, per station e per persona.", da: BUSTE + " e il calendario del LUL", come: "Ore pagate in più e, tra parentesi, la quota sulle ore lavorate del mese.", perche: "Per vedere dove si fanno sempre straordinari e chi ne fa di più." },
  ferie: { cosa: "I saldi di ferie, ROL ed ex festività per station e per persona, con la proiezione al 31/12.", da: BUSTE + ", aggiornate con il tracking del mese non ancora in busta", come: "Saldo = residuo dell'anno prima + maturato − goduto. La stima toglie il goduto scritto nel tracking; quando arriva la busta dopo vale la busta.", perche: "Le ferie non godute sono un debito: qui vedi quanto vale e chi ne ha di più." },
  multe: { cosa: "Multe stradali, danni e provvedimenti disciplinari trattenuti in busta, per station e per persona.", da: BUSTE, come: "Somma delle trattenute per tipo; un importo negativo è una restituzione.", perche: "Per vedere a chi si è tolto di più e quanto è stato recuperato." },
  organico: { cosa: "Quanti dipendenti ci sono, cosa va sistemato (telefoni, contratti, costi) e l'elenco dei somministrati con le scadenze.", da: "l'organico HR, il file dell'agenzia \"Query STD-SL\" e l'anagrafica dei costi", come: "Confronto persona per persona tra i file.", perche: "Per trovare usciti con il telefono ancora assegnato, contratti in scadenza e costi non aggiornati." },
  tracking: { cosa: "Le ore che la station ha scritto nel tracking contro quelle pagate in busta, persona per persona.", da: "Presenze Amazon → Fine mese e le buste", come: "Confronto voce per voce; differenze sotto un quarto d'ora non contano.", perche: "Ore diverse vogliono dire paga sbagliata o saldi di ferie che scendono dalla parte sbagliata." },
};

export default async function PersonaleBustePage({ searchParams }: { searchParams: Promise<{ cliente?: string; confronto?: string; scheda?: string; tutte?: string; anno?: string; adecco?: string }> }) {
  await requireSuperAdmin();
  const q = await searchParams;
  const gls = q.cliente === "gls", dove = gls ? "GLS" : { not: "GLS" };
  // una scheda per indirizzo: si leggono solo i dati della scheda aperta (la pagina intera pesava più di 3 MB)
  const scheda = SCHEDE.some(([id]) => id === q.scheda) && !(gls && SOLO_AMAZON.includes(q.scheda!)) ? q.scheda! : "costo";
  const serve = (...ids: string[]) => ids.includes(scheda);
  // un anno alla volta: tessere e colonne "Anno" / "Da inizio anno" non mescolano due anni. Predefinito: l'anno dell'ultima busta.
  const anni = [...new Set((await db.personaleBustaMese.findMany({ where: { station: dove }, distinct: ["mese"], select: { mese: true } })).map((x) => x.mese.slice(0, 4)))].sort();
  const anno = anni.includes(q.anno ?? "") ? q.anno! : anni.at(-1) ?? String(new Date().getFullYear());
  const nelAnno = { startsWith: `${anno}-` };
  const niente = <T,>() => Promise.resolve([] as T[]);
  // voci: ogni scheda legge solo quelle che usa. Costo e Ore guardano le sole righe di categoria (voce = ""), Ore solo due categorie.
  const doveVoci = serve("voci") ? { station: dove, mese: nelAnno } : serve("ore") ? { station: dove, mese: nelAnno, voce: "", categoria: { in: ["STRAORDINARI", "MAGGIORAZIONI"] } } : { station: dove, mese: nelAnno, voce: "" };
  // tutte le letture che non dipendono l'una dall'altra partono insieme
  const [tot, voci, ore, ratei, rotte, addebiti, rolExf, incroci, std, confronto, rateiF, oreAdecco, fatt, conto] = await Promise.all([
    db.personaleBustaMese.findMany({ where: { station: dove, mese: nelAnno }, orderBy: [{ mese: "asc" }, { station: "asc" }] }),
    serve("costo", "voci", "ore") ? db.personaleBustaVoce.findMany({ where: doveVoci }) : niente<Awaited<ReturnType<typeof db.personaleBustaVoce.findMany>>[number]>(),
    serve("ore") ? db.personaleOrePersona.findMany({ where: { station: dove, mese: nelAnno }, select: { mese: true, station: true, gruppo: true, codice: true, nome: true, qualifica: true, oreLav: true, ggLav: true, oreStr: true, oreMagg: true } }) : niente<OrePersona>(),
    serve("ferie") ? db.personaleRateiPersona.findMany({ where: { station: dove, mese: nelAnno } }) : niente<Awaited<ReturnType<typeof db.personaleRateiPersona.findMany>>[number]>(),
    serve("costo") ? db.personaleMese.findMany({ where: { station: dove, mese: nelAnno }, select: { mese: true, station: true, gruppo: true, rotte: true } }) : niente<{ mese: string; station: string; gruppo: string; rotte: number | null }>(),
    serve("multe") ? db.personaleAddebito.findMany({ where: { station: dove, mese: nelAnno }, orderBy: { mese: "asc" } }) : niente<Awaited<ReturnType<typeof db.personaleAddebito.findMany>>[number]>(),
    serve("ferie") ? rolExfInScadenza() : null,
    serve("organico") && !gls ? incrociOrganico() : null,
    serve("organico") ? ultimaQueryStd() : null,
    serve("tracking") && !gls ? datiConfronto(q.confronto) : null,
    gls || !serve("costo") ? [] : rateiFerie(),
    serve("tracking") && !gls ? datiOreAdecco(q.adecco) : null,
    // fatturato Amazon per DS e mese, come i ricavi del Conto economico (src/lib/conto/dati.ts): imponibile (avere) delle righe di fattura
    serve("costo") && !gls ? ricaviPerDsMese([Number(anno)]).catch(() => null) : null,
    // costo dei dipendenti com'è nel Conto economico (contabilità, poi consuntivo, poi stima); null = non si è letto
    serve("costo") && !gls ? costoPersonaleAmazon(`${anno}-01`, [`${anno}-12`, oggiRoma().slice(0, 7)].sort()[0], { rilancia: true }).catch((e) => { console.error("[buste] costo del Conto economico", e); return null; }) : undefined,
  ]);
  // solo i mesi fatturati fino alla fine: in un mese aperto la percentuale sarebbe gonfiata (src/lib/fatture/ricaviMese.ts)
  const ricavi: Record<string, number> = fatt ? Object.fromEntries(fatt.completi.map((k) => [k, fatt.valori[k]])) : {};
  const o = ore as OrePersona[];
  const r = ratei.map((x) => ({ ...x, gruppo: x.gruppo as Gruppo, ferieUnita: x.ferieUnita as "GG" | "ORE" })) as RateiCompleti[];
  const ultime = ultimiRatei(r);
  const [stime, valori] = await Promise.all([serve("ferie") ? stimeSaldi(ultime) : {}, gls || !serve("ferie") ? {} : valoriAssenze(ultime)]);
  // Costo: al conto servono solo le categorie che si tolgono dal lordo di competenza. Quali sono lo dice `costo` stesso
  // (una categoria conta se una sua riga sposta la competenza), così la regola resta scritta in un posto solo.
  const conta = new Map<string, boolean>();
  const sposta = (categoria: string) => { if (!conta.has(categoria)) conta.set(categoria, costo([{ mese: "", station: "", gruppo: "SIC", teste: 0, lordo: 0, tfr: 0, impInps: 0, senzaTotali: 0 }], [{ mese: "", station: "", gruppo: "SIC", categoria, voce: "", importo: 1, ore: 0, persone: 0 }]).competenza !== 0); return conta.get(categoria)!; };
  const vociScheda = (serve("costo") ? voci.filter((v) => sposta(v.categoria)) : voci).map((v) => ({ ...v, gruppo: v.gruppo as Gruppo })) satisfies VoceMese[];
  const ferieUltime: RateiPersona[] = ultime.map((x) => ({ mese: x.mese, station: x.station, gruppo: x.gruppo, codice: x.codice, nome: x.nome, qualifica: x.qualifica, ferieUnita: x.ferieUnita, ferieSaldo: x.ferieSaldo, ferieMatur: x.ferieMatur, ferieGoduto: x.ferieGoduto, rolSaldo: x.rolSaldo, exfestSaldo: x.exfestSaldo }));
  // le righe lunghe vanno al browser impacchettate (vedi pacco.ts): stessi valori, molto meno peso
  const dati: DatiBuste = {
    totali: tot.map((t) => ({ ...t, gruppo: t.gruppo as Gruppo })),
    voci: impacca(vociScheda, ["mese", "station", "gruppo", "categoria", "voce", "importo", "ore", "persone"]),
    oreStation: orePerStation(o),
    oreStr: impacca(o.filter((x) => x.oreStr > 0), ["mese", "station", "gruppo", "codice", "nome", "oreLav", "oreStr"]),
    ferieStation: feriePerStation(r),
    stime: impacca(conChiave(stime), ["k", "mese", "ferie", "rol", "exfest"]), rateiFerie: rateiF, fineAnno: impacca(fineAnnoInRighe(fineAnno(r, ultime, stime)), COLONNE_FINE_ANNO), valoriAssenze: impacca(conChiave(valori), ["k", "ferieGg", "rolH", "exfH"]),
    ferieUltime: impacca(ferieUltime, ["mese", "station", "gruppo", "codice", "nome", "qualifica", "ferieUnita", "ferieSaldo", "ferieMatur", "ferieGoduto", "rolSaldo", "exfestSaldo"]),
    addebiti: addebiti.map((a) => ({ mese: a.mese, station: a.station, gruppo: a.gruppo as Gruppo, codice: a.codice, nome: a.nome, tipo: a.tipo as TipoAddebito, voce: a.voce, importo: a.importo })),
    rotte: rotte.filter((x) => x.rotte !== null).map((x) => ({ mese: x.mese, station: x.station, gruppo: x.gruppo as Gruppo, rotte: x.rotte! })),
    ricavi,
    costoConto: conto && conto.filter((x) => x.pop === "SIC").map((x) => ({ mese: x.mese, ds: x.ds, importo: Math.round(x.importo * 100) / 100, fonte: x.fonte })),
  };
  // somministrati: al browser vanno solo i contratti del cliente aperto (Amazon o GLS), impacchettati
  const CAMPI_STD: Record<keyof ContrattoStd, 1> = { contratto: 1, matricola: 1, cognome: 1, nome: 1, cliente: 1, station: 1, stationFile: 1, mansione: 1, qualifica: 1, livello: 1, ftPt: 1, pctPt: 1, oreSettimana: 1, dataInizio: 1, primaFine: 1, fineProroga: 1, dataRealeFine: 1, numProroghe: 1, numContratti: 1, motivoCessazione: 1, tipoContratto: 1, ccnl: 1, tariffa: 1, costoOrario: 1, retribuzioneOraria: 1 };
  const stdScheda = std && { versione: std.versione, contratti: impacca(std.contratti.filter((c) => c.cliente === (gls ? "GLS" : "AMAZON")), Object.keys(CAMPI_STD) as (keyof ContrattoStd)[]) };
  const url = (p: Record<string, string>) => `/personale-buste?${new URLSearchParams({ scheda, ...(gls ? { cliente: "gls" } : {}), anno, ...p })}`;
  const pill = (attivo: boolean) => `inline-flex min-h-10 items-center rounded-full border px-4 py-1 text-sm font-semibold ${attivo ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const attiva = SCHEDE.find(([id]) => id === scheda)!;
  // ROL ed ex festività entro marzo: il riquadro c'è solo se qualcuno ne ha (stesso filtro di RolExf)
  const conRolExf = !!rolExf?.persone.some((p) => (p.station === "GLS") === gls);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/personale-buste" title={gls ? "Buste paga · GLS" : "Buste paga · Amazon"} subtitle="Quanto costano le persone, gli straordinari, le ferie e le multe, dalle buste paga."
        action={<div className="flex flex-wrap items-center gap-2 text-sm print:hidden max-sm:w-full">
          <Link className={pill(!gls)} aria-current={!gls ? "true" : undefined} href={`/personale-buste?scheda=${SOLO_AMAZON.includes(scheda) ? "costo" : scheda}`}>Amazon</Link>
          <Link className={pill(gls)} aria-current={gls ? "true" : undefined} href={`/personale-buste?cliente=gls&scheda=${SOLO_AMAZON.includes(scheda) ? "costo" : scheda}`}>GLS</Link>
          <a className="btn-secondary ml-auto" href={`/api/personale/buste${gls ? "?cliente=gls" : ""}`}>Scarica in Excel</a>
        </div>} />
      <div className="flex flex-col gap-2 print:hidden">
        <div className="[&>nav]:!mb-0"><Tabs etichetta="Pagine di «Costi, ferie e multe»" posto="sotto" attiva={url({ scheda })} schede={SCHEDE.filter(([id]) => !(gls && SOLO_AMAZON.includes(id))).map(([id, nome]) => ({ href: url({ scheda: id }), label: nome }))} /></div>
        {anni.length > 1 && SCHEDA_CLIENT[scheda] && <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Anno"><span className="mr-1 text-xs font-semibold text-ink-muted">Anno</span>{anni.map((a) => <Link key={a} href={url({ anno: a })} className={pill(anno === a)}>{a}</Link>)}</div>}
      </div>
      <h2 className="text-[22px] font-bold">{attiva[1]} {SCHEDA_CLIENT[scheda] && <span className="text-base font-normal text-ink-muted">{anno}</span>}<span className="text-base font-normal text-ink-muted max-sm:hidden"> · {attiva[2]}</span><Guida {...GUIDE[scheda]} /></h2>
      {/* «Ferie e permessi» (/costi/ferie) dal 24/12/2026 è una voce di Persone: stessi conti, ci si arriva anche da qui */}
      {scheda === "ferie" && (
        <Link href="/costi/ferie" className="card flex min-h-[56px] items-center justify-between gap-3 border-brand px-4 py-3 text-brand hover:bg-brand-light print:hidden">
          <span className="font-semibold">Quanto valgono in euro e cosa scade il 31 marzo<span className="block text-sm font-normal text-ink-muted">Il valore di oggi e quello al 31 dicembre, station per station.</span></span>
          <span aria-hidden className="text-xl">→</span>
        </Link>
      )}
      {scheda === "ferie" && tot.length > 0 && (
        <nav aria-label="Indice della scheda" className="card flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm">
          <span className="font-semibold">In questa scheda<Guida cosa="L'indice della scheda: i numeri in testa, poi una tabella per station e una per persona, l'andamento busta per busta e, da dicembre a marzo, i ROL e le ex festività da far godere entro marzo." da="Le stesse buste paga e lo stesso tracking della scheda." come="Ogni voce porta al suo riquadro più sotto." perche="Per arrivare subito alla tabella che serve senza scorrere tutta la pagina." /></span>
          <a className="text-brand underline" href="#ferie-sintesi">I numeri</a>
          <a className="text-brand underline" href="#ferie-station">Per station</a>
          <a className="text-brand underline" href="#ferie-persone">Per persona</a>
          <a className="text-brand underline" href="#ferie-andamento">Andamento busta per busta</a>
          {conRolExf && <a className="text-brand underline" href="#rol-exf">ROL ed ex festività entro marzo</a>}
        </nav>
      )}
      {scheda === "organico" && incroci && <Incroci d={incroci} />}
      {scheda === "organico" && <Somministrati key={gls ? "std-gls" : "std"} dati={stdScheda} gls={gls} oggi={new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })} />}
      {scheda === "tracking" && confronto && <Confronto d={confronto} />}
      {scheda === "tracking" && oreAdecco && <ConfrontoAdecco d={oreAdecco} url={(m) => `${url({ adecco: m })}#adecco`} />}
      {SCHEDA_CLIENT[scheda] && (tot.length === 0 ? <p className="card p-4 text-sm text-slate-600">Non c&apos;è ancora nessuna busta nel sito.</p> : <BusteClient key={`${gls ? "gls" : "amazon"}-${scheda}`} dati={dati} gls={gls} scheda={SCHEDA_CLIENT[scheda]} />)}
      {scheda === "ferie" && rolExf && <RolExf d={rolExf} gls={gls} tutte={q.tutte === "1"} hrefTutte={`${url({ tutte: "1" })}#rol-exf`} />}
      {/* prima i numeri della scheda, poi i lavori da fare dopo le buste e le altre pagine */}
      <DopoLeBuste gls={gls} />
    </div>
  );
}
