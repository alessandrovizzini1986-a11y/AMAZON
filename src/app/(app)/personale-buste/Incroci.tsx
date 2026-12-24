import Link from "next/link";
import { Guida } from "@/components/Guida";
import { sommaDi } from "@/domain/righeTotale";
import type { incrociOrganico } from "@/lib/personale/organico";

type Dati = NonNullable<Awaited<ReturnType<typeof incrociOrganico>>>;
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const mese = (m: string) => `${MESI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const data = (d: Date) => d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Rome" });
const chi = (p: { cognome: string; nome: string }) => `${p.cognome} ${p.nome}`;
/** L'elenco in «Scheda dei dipendenti», con la station e il filtro già messi. */
const anagrafica = (station: string, filtro: string) => `/personale-buste/anagrafica?${new URLSearchParams({ station, filtro })}`;

/** Numero di una cella che apre il suo elenco; passandoci sopra (o col fuoco da tastiera) mostra le prime righe. */
function Num({ n, href, righe, etichetta }: { n: number; href: string; righe?: [string, string][]; etichetta: string }) {
  if (!n) return null;
  return (
    <span className="group relative inline-block">
      <Link href={href} className="text-brand underline" aria-label={`${etichetta}: ${n}. Apri l'elenco`}>{n}</Link>
      {righe && righe.length > 0 && (
        <span role="tooltip" className="pointer-events-none absolute right-0 top-full z-30 mt-1 hidden w-[min(320px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-left text-sm font-normal shadow-lg group-focus-within:block group-hover:block">
          {righe.map(([a, b], i) => <span key={`${a}|${i}`} className="flex justify-between gap-4"><span className="truncate">{a}</span><span className="whitespace-nowrap font-mono">{b}</span></span>)}
          {n > righe.length && <span className="mt-1 block text-xs text-ink-muted">e altri {n - righe.length}: tocca il numero per vederli tutti</span>}
        </span>
      )}
    </span>
  );
}

/** Organico del file HR incrociato con telefoni, SIM e anagrafica costi: le cose da fare che nascono dal confronto. */
export function Incroci({ d }: { d: Dati }) {
  // «in forza» apre l'anagrafica dello stesso mese del numero, se c'è (se no l'ultima, e la pagina dice di che mese è)
  const inForza = (station: string, filtro = "forza") => `${anagrafica(station, filtro)}&versione=${d.versione}`;
  const usciti = (ps: Dati["usciti"], conStation: boolean) => ps.slice(0, 12).map((p) => [`${chi(p)}${conStation ? ` (${p.station})` : ""}`, `uscito il ${data(p.dataCessazione!)}`] as [string, string]);
  const autisti = sommaDi(d.perStation, (s) => s.autisti);
  const niente = !d.daRitirare.length && !d.inScadenza.length && !d.mancanoInCdl.length && !d.cdlDaTogliere.length && !d.stationDiversa.length;
  return (
    <section className="card flex flex-col gap-4 p-4 md:p-5" aria-labelledby="incroci">
      <div>
        <h2 id="incroci" className="text-[17px] font-semibold">Organico e controlli incrociati<Guida {...{ cosa: "Quanti dipendenti SIC ci sono per station secondo HR e, sotto, le cose da sistemare che escono dal confronto con le altre sezioni del sito.", da: "L'organico HR (il file HR del mese), confrontato con Telefoni e SIM e con l'anagrafica di Costo del personale Amazon.", come: "In forza = persone del file HR senza data di cessazione o con la cessazione dopo oggi. Usciti = persone del file HR con la data di cessazione già passata o entro i prossimi 30 giorni. Di cui autisti = mansione che contiene \"autista\". A termine = persone in forza con una data di scadenza del contratto. Tocca un numero per l'elenco delle persone in «Scheda dei dipendenti», con la station già scelta e, per «In forza» e «di cui autisti», solo chi c'è ancora (per «A termine» anche il filtro dei contratti a termine, ordinati per scadenza); passando sopra «Usciti» vedi i nomi.", perche: "Evita di ricontrollare a mano ogni mese telefoni, scadenze e anagrafica dei costi." }} /></h2>
        <p className="text-sm text-ink-muted">Dal file HR di {mese(d.versione)}: <Link className="text-brand underline" href={inForza("tutte")}>{d.attivi} dipendenti SIC in forza</Link>, <Num n={d.usciti.length} href={anagrafica("tutte", "cessati")} righe={usciti(d.usciti, true)} etichetta="Usciti nel mese" />{d.usciti.length ? "" : "0"} usciti nel mese. Il sito lo confronta con Telefoni e SIM e con l&apos;anagrafica di Costo del personale Amazon.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted"><th className="py-1 pr-3 font-normal">Station</th><th className="py-1 pr-3 text-right font-normal">In forza</th><th className="py-1 pr-3 text-right font-normal">di cui autisti</th><th className="py-1 pr-3 text-right font-normal">A termine</th><th className="py-1 pr-3 text-right font-normal">Usciti nel mese</th></tr></thead>
          <tbody>{d.perStation.map((s) => <tr key={s.station} className="border-t border-line"><td className="py-1 pr-3 font-medium">{s.station}</td><td className="py-1 pr-3 text-right tabular-nums"><Num n={s.attivi} href={inForza(s.station)} etichetta={`In forza ${s.station}`} />{s.attivi ? "" : "0"}</td><td className="py-1 pr-3 text-right tabular-nums"><Num n={s.autisti} href={inForza(s.station, "autisti")} etichetta={`Autisti ${s.station}`} />{s.autisti ? "" : "0"}</td><td className="py-1 pr-3 text-right tabular-nums"><Num n={s.aTermine} href={anagrafica(s.station, "termine")} etichetta={`A termine ${s.station}`} /></td><td className="py-1 pr-3 text-right tabular-nums"><Num n={s.usciti} href={anagrafica(s.station, "cessati")} righe={usciti(d.usciti.filter((p) => p.station === s.station), false)} etichetta={`Usciti ${s.station}`} /></td></tr>)}</tbody>
          <tfoot><tr className="border-t border-line font-semibold"><td className="py-1 pr-3">Totale</td><td className="py-1 pr-3 text-right tabular-nums"><Num n={d.attivi} href={inForza("tutte")} etichetta="In forza in tutto" />{d.attivi ? "" : "0"}</td><td className="py-1 pr-3 text-right tabular-nums"><Num n={autisti} href={inForza("tutte", "autisti")} etichetta="Autisti in tutto" />{autisti ? "" : "0"}</td><td className="py-1 pr-3 text-right tabular-nums"><Num n={sommaDi(d.perStation, (s) => s.aTermine)} href={anagrafica("tutte", "termine")} etichetta="A termine in tutto" /></td><td className="py-1 pr-3 text-right tabular-nums"><Num n={d.usciti.length} href={anagrafica("tutte", "cessati")} righe={usciti(d.usciti, true)} etichetta="Usciti in tutto" /></td></tr></tfoot>
        </table>
      </div>
      {niente && <p className="rounded-control bg-ok-soft px-3 py-2 text-sm text-ok">✓ Nessuna cosa da fare dal confronto.</p>}
      {d.daRitirare.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Usciti con telefono o SIM ancora a loro nome ({d.daRitirare.length})<Guida {...{ cosa: "Le persone uscite dall'azienda che risultano ancora con un telefono o una SIM.", da: "L'organico HR (il file HR del mese) e la sezione Telefoni e SIM.", come: "Per ogni uscito si cercano i telefoni e le SIM assegnati allo stesso nome (senza badare a maiuscole, accenti e ordine di nome e cognome). Non contano i dispositivi segnati come restituiti, rotti, smarriti, rubati, a rotazione o di scorta.", perche: "Sono dispositivi da ritirare o da riassegnare." }} /></h3>
          <ul className="flex flex-col gap-1 text-sm">{d.daRitirare.map((x) => <li key={x.persona.cf}><b>{chi(x.persona)}</b> · {x.persona.station} · uscito il {data(x.persona.dataCessazione!)}{x.persona.causaCessazione ? ` (${x.persona.causaCessazione.toLowerCase()})` : ""}: {x.dispositivi.map((y) => y.cosa).join(", ")}</li>)}</ul>
          <p className="mt-1 text-xs text-ink-muted">Ritira il dispositivo e segna lo stato in <Link className="underline" href="/telefoni">Telefoni e SIM</Link>: sparisce da qui.</p>
        </div>
      )}
      {d.inScadenza.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Contratti a termine che scadono entro 60 giorni ({d.inScadenza.length})<Guida {...{ cosa: "I dipendenti a termine con il contratto che scade nei prossimi 60 giorni.", da: "L'organico HR (il file HR del mese): la data di scadenza del contratto.", come: "Persone senza data di cessazione con la scadenza del contratto tra ieri e i prossimi 60 giorni, dalla più vicina.", perche: "Per decidere in tempo se rinnovare." }} /></h3>
          <ul className="flex flex-col gap-1 text-sm">{d.inScadenza.map((x) => <li key={x.persona.cf}><b>{chi(x.persona)}</b> · {x.persona.station} · scade il {data(x.persona.scadenzaTd!)} (tra {x.giorni} giorni)</li>)}</ul>
        </div>
      )}
      {(d.mancanoInCdl.length > 0 || d.cdlDaTogliere.length > 0 || d.stationDiversa.length > 0) && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Anagrafica dei costi{d.versioneCdl ? ` (di ${mese(d.versioneCdl)})` : ""} da aggiornare<Guida {...{ cosa: "Le differenze tra chi è in forza per HR e chi è nell'anagrafica dei costi: chi manca, chi c'è ancora ma è uscito, chi ha una station diversa.", da: "L'organico HR (il file HR del mese) e l'anagrafica dei costi caricata in Costo del personale Amazon → Parametri e anagrafica.", come: "La persona si cerca per codice fiscale e, se non si trova, per nome. Senza costo = in forza per HR ma assente dall'anagrafica dei costi. Non più in forza = nell'anagrafica dei costi ma uscita o non più nel file HR (solo le station che sono nel file HR). Station diversa = stesso codice fiscale, station diversa nei due file.", perche: "La stima del costo dei SIC usa l'anagrafica dei costi: se non è aggiornata conta persone sbagliate." }} /></h3>
          <ul className="flex flex-col gap-1 text-sm">
            {d.mancanoInCdl.length > 0 && <li><b>{d.mancanoInCdl.length} in forza ma senza costo:</b> {d.mancanoInCdl.map((p) => `${chi(p)} (${p.station})`).join(", ")}</li>}
            {d.cdlDaTogliere.length > 0 && <li><b>{d.cdlDaTogliere.length} con costo ma non più in forza:</b> {d.cdlDaTogliere.map((p) => `${chi(p)} (${p.station})`).join(", ")}</li>}
            {d.stationDiversa.length > 0 && <li><b>{d.stationDiversa.length} con station diversa:</b> {d.stationDiversa.map((x) => `${chi(x.persona)} (costi ${x.cdl}, HR ${x.persona.station})`).join(", ")}</li>}
          </ul>
          <p className="mt-1 text-xs text-ink-muted">Finché l&apos;anagrafica non è aggiornata la stima dei SIC conta persone sbagliate. Chiedi a HR il file dei costi aggiornato e caricalo in <Link className="underline" href="/costi/parametri?sezione=anagrafica">Costo del personale Amazon → Parametri e anagrafica</Link>.</p>
        </div>
      )}
    </section>
  );
}
