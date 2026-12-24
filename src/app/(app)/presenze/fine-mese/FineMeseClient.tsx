"use client";

import { fmtDateTime } from "@/lib/format";
import { avvisa } from "@/lib/avvisi";
import { SelettoreMese } from "@/components/SelettoreMese";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SheetGrid } from "@/domain/presenze/grid";
import { controlloFineMese, type EsitoFineMese } from "@/domain/presenze/controlloFineMese";
import { giorniDelMese } from "@/domain/presenze/domeniche";
import { messaggioFineMese, nomeMese, risultatiFineMese, stationsConDati } from "@/domain/presenze/vistaFineMese";
import { ddmm, entroGiorniLavorativi } from "@/domain/presenze/messaggi";
import { STATIONS, type Station } from "@/domain/presenze/regole";
import { esitiPerStation, fraseStation, fraseTutte, type EsitoStation } from "@/domain/presenze/zucchettiOps";
import type { OreSalvatePerMese } from "@/lib/presenze/oreSalvate";
import { statoOreSalvate } from "@/domain/presenze/oreSalvate";
import { PASSO } from "@/domain/percorsi/percorso";
import { etichettaMese } from "@/lib/mesi";
import { fraseStatoMese, ultimoSalvato } from "./sintesi";
import { caricaDatiMese } from "@/lib/presenze/carica";
import { MalattieMese } from "../MalattieMese";
import { InvioTracking } from "./InvioTracking";
import { statoInvii, type Invii } from "@/domain/percorsi/lavori";
import { scarica } from "@/lib/presenze/excelUtil";
import { salvaEsecuzione, salvaOreTracking } from "../actions";
import { leggiLavoratori } from "@/domain/presenze/lavoratori";
import { oreDalTracking } from "@/domain/personale/confronto";
import { CopiaMessaggio } from "../CopiaMessaggio";
import type { RunSalvata } from "../settimanale/SettimanaleClient";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { IMPOSTAZIONI_PRESENZE, percorsoMenu } from "@/components/navModel";
import { Esplodi } from "@/components/Esplodi";
import { PassoDopo } from "@/components/PassoDopo";
import { useAvvisoUscita } from "@/components/Percorso";
import { BloccoMog } from "../BloccoMog";
import { BloccoAdecco } from "../BloccoAdecco";
import type { TrackingInput } from "@/domain/presenze/controlloSettimanale";

const oggiIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const mesePrecedente = () => {
  const d = new Date(oggiIso().slice(0, 7) + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};
/** GG/MM/AAAA a Roma: scritto uguale dal server e da ogni browser */
const giornoIt = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }).split("-").reverse().join("/");
const TONO = { ok: "text-ok", no: "text-danger", manca: "text-warn" } as const;
const quanti = (q: number, uno: string, tanti: string) => `${q} ${q === 1 ? uno : tanti}`;
const somma = (xs: number[]) => xs.reduce((t, x) => t + x, 0);
const n2 = (x: number) => (Math.round(x * 100) / 100).toLocaleString("it-IT");

export function FineMeseClient({ mese: meseChiesto, referenti, runs, ore, invii, canRun, costi }: {
  /** mese dell'indirizzo (?mese=), per chi arriva da un collegamento che ne nomina uno */ mese?: string;
  referenti: Record<string, string>; /** null = il sito non è riuscito a leggerle */ runs: RunSalvata[] | null; canRun: boolean;
  /** le ore del mese già salvate, mese per mese (null = il sito non ha risposto) */ ore: OreSalvatePerMese | null;
  /** le spunte «tracking mandati», mese per mese (null = il sito non ha risposto) */ invii: Record<string, Invii> | null;
  /** può calcolare i costi: a presenze chiuse gli si propone il passo dopo */ costi: boolean;
}) {
  const router = useRouter();
  const [mese, setMese] = useState(() => meseChiesto ?? mesePrecedente());
  const [stato, setStato] = useState("");
  const [errori, setErrori] = useState<string[]>([]);
  const [esito, setEsito] = useState<EsitoFineMese | null>(null);
  /** la risposta station per station: anche quelle a cui manca un file */
  const [stations, setStations] = useState<EsitoStation[]>([]);
  const [lavoro, setLavoro] = useState(false);
  const [stMatrice, setStMatrice] = useState<Station | "">("");
  const [mogIn, setMogIn] = useState<{ mese: string; finoA: string; tracking: TrackingInput[] } | null>(null);
  const [salvata, setSalvata] = useState<string | null>(null);
  const [oreSalvate, setOreSalvate] = useState<number | null>(null);
  /** conta i controlli fatti: il riquadro delle malattie si rilegge a ogni controllo */
  const [giro, setGiro] = useState(0);
  useAvvisoUscita(!!esito && !salvata);

  const esegui = async () => {
    setLavoro(true); setErrori([]); setEsito(null); setSalvata(null); setOreSalvate(null);
    try {
      const dati = await caricaDatiMese(mese, setStato);
      setMogIn({ mese: mese, finoA: `${mese}-31`, tracking: dati.tracking.filter((t) => t.tipo === "STD") });
      const err = [...dati.avvisi];
      const map = (tipo: "SIC" | "STD") => Object.fromEntries(dati.tracking.filter((t) => t.tipo === tipo).map((t) => [t.station, t.sheets])) as Partial<Record<Station, SheetGrid[]>>;
      const sic = map("SIC");
      const zuc = Object.fromEntries(dati.zucchetti.map((z) => [z.station, z.sheets])) as Partial<Record<Station, SheetGrid[]>>;
      if (!Object.keys(sic).length) err.push("Nessun tracking SIC del mese nell'archivio: caricalo nel passo 1.");
      if (!Object.keys(zuc).length) err.push("Nessun file Zucchetti del mese nell'archivio: caricalo nel passo 1.");
      setStato("Confronto in corso…");
      await new Promise((r) => setTimeout(r, 0));
      const e = controlloFineMese({ trackingSic: sic, trackingStd: map("STD"), zucchetti: zuc, anno: Number(mese.slice(0, 4)), mese: Number(mese.slice(5, 7)) });
      err.push(...e.mancanti);
      // ore del mese per persona: servono a Buste paga (stima di ferie e permessi, confronto tracking–busta). Al sito vanno solo i totali
      if (canRun) {
        const [anno, m] = [Number(mese.slice(0, 4)), Number(mese.slice(5, 7))];
        const ore = dati.tracking.flatMap((t) => { try { return oreDalTracking(leggiLavoratori(t.sheets, anno, m).lavoratori, mese, t.station, t.tipo); } catch { return []; } });
        try { const { ok } = await salvaOreTracking(ore.map((o) => ({ ...o, gruppo: o.gruppo as "SIC" | "STD" }))); setOreSalvate(ok); if (ok) router.refresh(); } catch { setOreSalvate(null); err.push("Non sono riuscito a salvare le ore del mese per Buste paga: riprova il controllo."); }
      }
      setStations(esitiPerStation(e, STATIONS, { tracking: Object.keys(sic), zucchetti: Object.keys(zuc) }));
      setEsito(e); setErrori(err); setStato(""); setGiro((x) => x + 1);
      setStMatrice(e.riepilogo[0]?.station ?? "");
    } catch (e) {
      setErrori([e instanceof Error ? e.message : "Errore nella lettura dei file"]);
    } finally {
      setLavoro(false); setStato("");
    }
  };

  const entro = entroGiorniLavorativi(oggiIso());
  const messaggi = esito ? stationsConDati(esito).map((s) => messaggioFineMese(esito, s, referenti[s] ?? null, entro)).filter((m) => m.nAnomalie > 0) : [];
  const nConsec = esito?.consecutivi.length ?? 0;
  const seiDom = esito ? Object.entries(esito.tabellaSeiPiuDom).flatMap(([st, t]) => Object.entries(t ?? {}).flatMap(([dom, nomi]) => nomi.map((n) => ({ station: st, dom: Number(dom), nome: n })))) : [];
  const giorni = esito ? giorniDelMese(esito.anno, esito.mese) : [];

  const excel = async () => { if (esito) await scarica((await import("@/lib/presenze/excelFineMese")).excelFineMese(esito), `Controllo_fine_mese_${mese}.xlsx`); };
  const salva = async () => {
    if (!esito) return;
    const ultimo = giorni[giorni.length - 1];
    const { id } = await salvaEsecuzione({
      tipo: "FINE_MESE", station: null, periodoDa: `${mese}-01`, periodoA: ultimo,
      riepilogo: { stations: esito.riepilogo, consecutivi: nConsec, seiPiuDom: seiDom.length },
      risultati: risultatiFineMese(esito).map((r) => ({ ...r, oreTracking: Math.round(r.oreTracking * 100) / 100, nota: r.nota.slice(0, 2000) })),
    });
    setSalvata(id);
    avvisa("Esecuzione di fine mese salvata");
    router.refresh();
  };

  const matrice = esito && stMatrice ? esito.matrici[stMatrice] ?? [] : [];
  const perLav = new Map<string, { nome: string; g: Map<string, (typeof matrice)[number]> }>();
  for (const x of matrice) {
    if (!perLav.has(x.matricola)) perLav.set(x.matricola, { nome: x.lavoratore, g: new Map() });
    perLav.get(x.matricola)!.g.set(x.data, x);
  }
  // cambiando mese il risultato di prima si toglie: altrimenti si leggerebbe, e si salverebbe, sotto il mese sbagliato
  const cambiaMese = (m: string) => { if (lavoro) return; setMese(m); setEsito(null); setStations([]); setErrori([]); setSalvata(null); setOreSalvate(null); setMogIn(null); };
  const salvato = runs ? ultimoSalvato(runs, mese) : undefined;
  const prima = fraseStatoMese({ nomeMese: etichettaMese(mese).toLowerCase(), ultimo: salvato ? giornoIt(salvato) : salvato, ore: ore && mese >= ore.da ? ore.perMese[mese] ?? statoOreSalvate([], STATIONS) : null });
  const tutte = esito ? fraseTutte(stations, nomeMese(esito.anno, esito.mese), "in tutte le station") : null;
  const tornano = stations.filter((x) => x.torna).map((x) => x.station), altre = stations.filter((x) => !x.torna);
  const personeDelta = esito ? new Set(esito.delta.map((d) => `${d.station}|${d.matricola}`)).size : 0;
  const conDelta = [...perLav.entries()].filter(([, v]) => [...v.g.values()].some((c) => Math.abs(c.delta) > 0.01));

  return (
    <div className="flex flex-col gap-6">
      <section className="card flex flex-col gap-3 p-4 md:p-5">
        {!esito && prima && <p className="text-[17px] font-semibold leading-snug">{prima}</p>}
        <div className="flex flex-wrap items-end gap-3">
          <SelettoreMese value={mese} onChange={cambiaMese} />
          <div className="text-xs text-ink-muted">Servono: tracking SIC (e STD per i consecutivi) e file Zucchetti del mese, per ogni station.</div>
          <button type="button" className="btn-primary ml-auto h-11" onClick={esegui} disabled={lavoro || !mese}>{lavoro ? "Controllo in corso…" : "Esegui controllo"}</button> <Aiuto k="presenze.finemese.esegui" />
        </div>
        {stato && <p className="text-sm text-ink-muted">{stato}</p>}
      </section>

      {esito && tutte && (
        <section className="card flex flex-col gap-3 p-4 md:p-5" aria-live="polite">
          <div>
            <h2 className="text-[15px] font-semibold text-ink-muted">{etichettaMese(mese)}: torna tutto con Zucchetti?<Guida
              cosa="Per ogni station, se le ore del tracking dei dipendenti e quelle del cartellino Zucchetti sono uguali, giorno per giorno."
              da="I tracking SIC e gli export Zucchetti del mese, caricati in Presenze Amazon → Archivio file."
              come="Torna tutto quando non c'è nessun giorno con ore diverse e nessuna persona che compare da una parte sola. Dove manca uno dei due file il confronto non si può fare e la risposta non è mai «sì»."
              perche="Le buste si fanno con Zucchetti: una differenza qui diventa una busta sbagliata." /></h2>
            <p className={`mt-1 text-[19px] font-semibold leading-snug ${TONO[tutte.tono]}`}>{tutte.testo}</p>
          </div>
          {altre.length > 0 && <ul className="flex flex-col gap-1.5 text-sm">
            {altre.map((r) => <li key={r.station}><b className="font-mono">{r.station}</b> <span className={r.torna === null ? "text-warn" : "text-danger"}>{fraseStation(r)}</span></li>)}
            {tornano.length > 0 && <li><b className="font-mono">{tornano.join(", ")}</b> <span className="text-ok">Sì, torna tutto.</span></li>}
          </ul>}
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {canRun && <><button type="button" className="btn-primary h-10" onClick={salva} disabled={!!salvata}>{salvata ? "Salvata ✓" : "Salva esecuzione"}</button> <Aiuto k="presenze.salva" /></>}
            <button type="button" className="btn-secondary h-10" onClick={excel}>Scarica Excel</button> <Aiuto k="presenze.finemese.excel" />
            {salvata && <Link className="text-sm font-semibold text-brand hover:underline" href={`/presenze/esecuzioni/${salvata}`}>Apri per segnare gli esiti →</Link>}
          </div>
          {canRun && !salvata && <p className="text-sm text-warn">Questo controllo non è ancora salvato: se esci dalla pagina si perde. Per tenerlo premi «Salva esecuzione».</p>}
          {oreSalvate !== null && oreSalvate > 0 && <p className="text-sm text-ok">✓ Le ore del mese di {oreSalvate} persone invece sono già salvate per Buste paga: stima di ferie e permessi a fine mese e confronto tra tracking e buste.</p>}
          {salvata && costi && <PassoDopo quando="Presenze salvate, adesso i costi" passo={PASSO.stimaCosti(mese)} />}
        </section>
      )}

      {errori.length > 0 && (
        <ul className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">
          {errori.map((e, i) => <li key={i}>• {e}</li>)}
        </ul>
      )}

      {canRun && mogIn && !lavoro && <BloccoMog mese={mogIn.mese} finoA={mogIn.finoA} tracking={mogIn.tracking} modo="finemese" canSave={canRun} />}

      {esito && <MalattieMese mese={mese} quando={giro} />}

      {/* dopo il controllo e il monte ore: prima si guarda, poi si manda */}
      <InvioTracking key={mese} mese={mese} finito={mese < oggiIso().slice(0, 7)} letti={invii && (invii[mese] ?? statoInvii([]))} canRun={canRun} />

      {esito && (
        <>
          {messaggi.length > 0 && (
            <section>
              <h2 className="mb-3 text-[19px] font-semibold">Messaggi Teams per gli Ops<Guida cosa="Un messaggio già scritto per ogni station che ha righe da sistemare, con la tabella dei casi." da={`Il controllo di fine mese appena eseguito. Il nome nel saluto viene da ${percorsoMenu("/presenze/configurazione", IMPOSTAZIONI_PRESENZE)}.`} come="Entrano solo le station con almeno un'anomalia. La risposta è chiesta entro 2 giorni lavorativi da oggi." perche="Per chiedere agli Ops senza riscrivere nulla: copi e incolli in Teams." /></h2>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{messaggi.map((m) => <CopiaMessaggio key={m.station} m={m} />)}</div>
            </section>
          )}

          <Esplodi id="giorni-diversi" titolo="Giorni con ore diverse" riassunto={esito.delta.length ? <b>{quanti(esito.delta.length, "giorno", "giorni")}, {quanti(personeDelta, "persona", "persone")}</b> : "Nessun giorno diverso dove il confronto si è potuto fare."}>
            <p className="mb-2 text-sm text-ink-muted">Persona per persona, i giorni in cui tracking e Zucchetti non hanno le stesse ore.<Guida cosa="I giorni in cui le ore del tracking e quelle di Zucchetti non coincidono, per i dipendenti SIC." da="I tracking SIC delle station e gli export Zucchetti del mese, caricati in Presenze Amazon → Archivio file." come="Delta = ore del tracking (lavoro e assenze) meno ore di Zucchetti. «Manca su Zucchetti» = ore solo nel tracking; «manca su tracking» = ore solo su Zucchetti; negli altri casi «ore diverse»." perche="Ogni differenza va chiarita con la station prima di chiudere il mese." /></p>
            {esito.delta.length > 0 && (
              <div className="overflow-x-auto">
                <table className="table-base text-sm">
                  <thead><tr><th>Station</th><th>Matricola</th><th>Lavoratore</th><th>Giorno</th><th>Ore tracking</th><th>Ore Zucchetti</th><th>Delta</th><th>Lettura</th><th>Voci tracking</th></tr></thead>
                  <tbody>
                    {esito.delta.map((d, i) => (
                      <tr key={i}>
                        <td className="font-mono">{d.station}</td><td className="font-mono">{d.matricola}</td><td className="font-semibold">{d.lavoratore}</td><td>{d.giorno} {ddmm(d.data)}</td>
                        <td>{n2(d.oreTracking)}</td><td>{n2(d.oreZucchetti)}</td><td className={`font-bold ${d.delta > 0 ? "text-danger" : "text-warn"}`}>{d.delta > 0 ? "+" : ""}{n2(d.delta)}</td><td>{d.lettura}</td><td className="text-ink-muted">{d.vociTracking}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{quanti(personeDelta, "persona", "persone")}</td><td>{quanti(esito.delta.length, "giorno", "giorni")}</td><td>{n2(somma(esito.delta.map((d) => d.oreTracking)))}</td><td>{n2(somma(esito.delta.map((d) => d.oreZucchetti)))}</td><td>{n2(somma(esito.delta.map((d) => d.delta)))}</td><td></td><td></td></tr></tfoot>
                </table>
              </div>
            )}
          </Esplodi>

          <Esplodi id="non-abbinati" titolo="Persone che ci sono da una parte sola" riassunto={esito.nonAbbinati.length ? <b>{quanti(esito.nonAbbinati.length, "persona", "persone")}</b> : "Nessuna: sono tutte abbinate."}>
            <p className="mb-2 text-sm text-ink-muted">Chi compare solo nel tracking o solo in Zucchetti.<Guida cosa="Chi compare solo nel tracking o solo in Zucchetti." da="I tracking SIC delle station e gli export Zucchetti del mese, caricati in Presenze Amazon → Archivio file." come="Le persone si abbinano per matricola e, se non basta, per nome. Chi resta fuori finisce qui con le sue ore del mese." perche="Chi non è abbinato non viene confrontato: può essere un nuovo assunto, un cessato o un nome scritto in modo diverso." /></p>
            {esito.nonAbbinati.length > 0 && (
              <div className="overflow-x-auto">
                <table className="table-base text-sm">
                  <thead><tr><th>Station</th><th>Dove</th><th>Matricola</th><th>Lavoratore</th><th>Contratto</th><th>Ore mese</th><th>Nota</th></tr></thead>
                  <tbody>{esito.nonAbbinati.map((x, i) => <tr key={i}><td className="font-mono">{x.station}</td><td>{x.fonte === "TRACKING" ? "solo tracking" : "solo Zucchetti"}</td><td className="font-mono">{x.matricola}</td><td className="font-semibold">{x.lavoratore}</td><td>{x.contratto}</td><td>{n2(x.oreMese)}</td><td className="text-ink-muted">{x.nota}</td></tr>)}</tbody>
                  <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td></td><td>{quanti(esito.nonAbbinati.length, "persona", "persone")}</td><td></td><td>{n2(somma(esito.nonAbbinati.map((x) => x.oreMese)))}</td><td></td></tr></tfoot>
                </table>
              </div>
            )}
          </Esplodi>

          <Esplodi id="matrice" titolo="Matrice tracking | Zucchetti, giorno per giorno" riassunto="Una station alla volta: le ore delle due parti di chi ha almeno un giorno diverso.">
            <div className="mb-3 flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Station
                <select className="input h-10 w-32" value={stMatrice} onChange={(e) => setStMatrice(e.target.value as Station)}>
                  {esito.riepilogo.map((r) => <option key={r.station}>{r.station}</option>)}
                </select>
              </label>
              <p className="min-w-0 flex-1 text-sm text-ink-muted">Solo i lavoratori con almeno un giorno diverso ({conDelta.length} su {perLav.size}). Per ogni giorno: ore tracking / ore Zucchetti.<Guida cosa="Per la station scelta, giorno per giorno, le ore del tracking e quelle di Zucchetti di chi ha almeno una differenza." da="I tracking SIC delle station e gli export Zucchetti del mese, caricati in Presenze Amazon → Archivio file." come="In ogni cella: ore tracking / ore Zucchetti. Rosso = il tracking ha più ore; giallo = ne ha meno; grigio = coincidono." perche="Per vedere a colpo d'occhio in quali giorni cade la differenza di ogni persona." /></p>
            </div>
            {conDelta.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead><tr className="text-left text-[11px] uppercase text-ink-muted"><th className="sticky left-0 bg-surface-raised px-2 py-2">Lavoratore</th>{giorni.map((d) => <th key={d} className="px-1 text-center">{Number(d.slice(8))}</th>)}</tr></thead>
                  <tbody>
                    {conDelta.map(([k, v]) => (
                      <tr key={k} className="border-t border-[#eef1f4]">
                        <td className="sticky left-0 whitespace-nowrap bg-surface-raised px-2 py-1.5 font-semibold">{v.nome}</td>
                        {giorni.map((d) => {
                          const c = v.g.get(d);
                          const diff = c && Math.abs(c.delta) > 0.01;
                          return <td key={d} className={`whitespace-nowrap px-1 text-center ${diff ? (c!.delta > 0 ? "bg-danger-soft font-bold text-danger" : "bg-warn-soft font-bold text-warn") : "text-ink-faint"}`}>{c && (c.tracking || c.zucchetti) ? `${n2(c.tracking)}/${n2(c.zucchetti)}` : ""}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr className="border-t border-[#eef1f4] font-semibold"><td className="sticky left-0 whitespace-nowrap bg-surface-raised px-2 py-1.5">Totale</td>
                    {giorni.map((d) => { const xs = conDelta.map(([, v]) => v.g.get(d)), t = somma(xs.map((c) => c?.tracking ?? 0)), z = somma(xs.map((c) => c?.zucchetti ?? 0)); return <td key={d} className="whitespace-nowrap px-1 text-center">{t || z ? `${n2(t)}/${n2(z)}` : ""}</td>; })}</tr></tfoot>
                </table>
              </div>
            )}
          </Esplodi>

          <Esplodi id="riepilogo" titolo="I numeri station per station" riassunto={`${quanti(somma(esito.riepilogo.map((r) => r.abbinati)), "persona confrontata", "persone confrontate")} in ${quanti(esito.riepilogo.length, "station", "station")}.`}>
            <p className="mb-2 text-sm text-ink-muted">Persone, differenze e ore del mese, per ogni station.<Guida cosa="Per ogni station i casi trovati nel mese: differenze di ore tra tracking e Zucchetti, persone non abbinate, domeniche e giorni consecutivi." da="il tracking SIC e il cartellino Zucchetti caricati nell'archivio Presenze" perche="Per sapere cosa sistemare prima della chiusura delle buste." /></p>
            <div className="overflow-x-auto">
              <table className="table-base text-sm">
                <thead><tr><th>Station</th><th>Lav. tracking</th><th>Lav. Zucchetti</th><th>Abbinati</th><th>Solo tracking</th><th>Solo Zucchetti</th><th>Giorni con delta</th><th>Delta ore</th><th>Ore tracking</th><th>Ore Zucchetti</th></tr></thead>
                <tbody>
                  {esito.riepilogo.map((r) => (
                    <tr key={r.station}>
                      <td className="font-mono font-semibold">{r.station}</td><td>{r.lavoratoriTracking}</td><td>{r.lavoratoriZucchetti}</td><td>{r.abbinati}</td>
                      <td className={r.soloTracking ? "font-bold text-warn" : ""}>{r.soloTracking}</td><td className={r.soloZucchetti ? "font-bold text-warn" : ""}>{r.soloZucchetti}</td>
                      <td className={r.giorniConDelta ? "font-bold text-danger" : ""}>{r.giorniConDelta}</td><td>{n2(r.deltaOreTot)}</td><td>{n2(r.oreTrackingTot)}</td><td>{n2(r.oreZucchettiTot)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td><td>{somma(esito.riepilogo.map((r) => r.lavoratoriTracking))}</td><td>{somma(esito.riepilogo.map((r) => r.lavoratoriZucchetti))}</td><td>{somma(esito.riepilogo.map((r) => r.abbinati))}</td><td>{somma(esito.riepilogo.map((r) => r.soloTracking))}</td><td>{somma(esito.riepilogo.map((r) => r.soloZucchetti))}</td><td>{somma(esito.riepilogo.map((r) => r.giorniConDelta))}</td><td>{n2(somma(esito.riepilogo.map((r) => r.deltaOreTot)))}</td><td>{n2(somma(esito.riepilogo.map((r) => r.oreTrackingTot)))}</td><td>{n2(somma(esito.riepilogo.map((r) => r.oreZucchettiTot)))}</td></tr></tfoot>
              </table>
            </div>
          </Esplodi>
        </>
      )}

      {canRun && mogIn && !lavoro && <BloccoAdecco mese={mogIn.mese} tracking={mogIn.tracking} />}

      {esito && (
        <Esplodi id="giorni-di-fila" titolo="Giorni di fila e domeniche" riassunto={<>{nConsec ? <b className="text-danger">{quanti(nConsec, "persona", "persone")} con 7 o più giorni di fila</b> : "Nessuno con 7 o più giorni di fila"} · 6° giorno di domenica: {quanti(seiDom.length, "caso", "casi")}</>}>
          <h3 className="mb-2 text-[15px] font-semibold">7 o più giorni consecutivi ({nConsec})<Guida cosa="L'elenco dei lavoratori con 7 o più giorni di fila, con le date della serie e quanti giorni sono." da="I file di tracking SIC e STD caricati dalle station in Presenze Amazon → Archivio file." come="Per ognuno è la serie più lunga di giorni con ore di lavoro nel mese." perche="Per sapere chi sono e in quali giorni, e chiederne conto agli Ops." /></h3>
          {nConsec === 0 ? <p className="text-sm text-ink-muted">Nessuno.</p> : (
            <div className="overflow-x-auto">
              <table className="table-base text-sm">
                <thead><tr><th>Station</th><th>Tipo</th><th>Lavoratore</th><th>Dal–al</th><th>N. giorni</th></tr></thead>
                <tbody>{esito.consecutivi.map((c, i) => <tr key={i}><td className="font-mono">{c.station}</td><td>{c.tipo}</td><td className="font-semibold">{c.lavoratore}</td><td>{ddmm(c.dal)}–{ddmm(c.al)}</td><td className="font-bold text-danger">{c.giorni}</td></tr>)}</tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{quanti(nConsec, "persona", "persone")}</td><td></td><td>la serie più lunga: {Math.max(...esito.consecutivi.map((c) => c.giorni))}</td></tr></tfoot>
              </table>
            </div>
          )}
          <h3 className="mb-2 mt-5 text-[15px] font-semibold">6° giorno di domenica (SIC): 5 giorni + la domenica ({seiDom.length})<Guida cosa="Chi ha lavorato la domenica come sesto giorno, e in quale domenica." da="I file di tracking SIC caricati dalle station in Presenze Amazon → Archivio file." come="Per ogni domenica si guardano i 7 giorni che finiscono con quella domenica: è un caso se i giorni lavorati sono 6 e la domenica è tra questi." perche="Per avere i nomi dietro al numero del riquadro in alto." /></h3>
          {seiDom.length === 0 ? <p className="text-sm text-ink-muted">Nessun caso.</p> : (
            <div className="overflow-x-auto">
              <table className="table-base text-sm">
                <thead><tr><th>Station</th><th>Domenica</th><th>Lavoratore</th></tr></thead>
                <tbody>{seiDom.map((x, i) => <tr key={i}><td className="font-mono">{x.station}</td><td>{String(x.dom).padStart(2, "0")}/{mese.slice(5, 7)}</td><td>{x.nome}</td></tr>)}</tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td><td>{quanti(seiDom.length, "caso", "casi")}</td><td>{quanti(new Set(seiDom.map((x) => `${x.station}|${x.nome}`)).size, "persona", "persone")}</td></tr></tfoot>
              </table>
            </div>
          )}
        </Esplodi>
      )}

      <section className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Esecuzioni salvate<Guida cosa="Gli ultimi 20 controlli di fine mese salvati: quante righe avevano e quante sono ancora aperte." da="I controlli salvati nel sito con il pulsante «Salva esecuzione»." come="«Ancora aperte» = righe a cui non è stato ancora dato l'esito Chiuso o Giustificato." perche="Per riaprire un controllo già fatto e segnare le risposte degli Ops." /></h2>
        {!runs ? <p className="text-sm text-warn">Non riesco a leggere le esecuzioni salvate: ricarica la pagina tra poco.</p> : runs.length === 0 ? <p className="text-sm text-ink-muted">Nessuna esecuzione salvata.</p> : (
          <table className="table-base text-sm">
            <thead><tr><th>Mese</th><th>Righe</th><th>Ancora aperte</th><th>Eseguita da</th><th>Il</th><th></th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>{r.a.slice(5, 7)}/{r.a.slice(0, 4)}</td><td>{r.nAlert}</td>
                  <td className={r.aperti ? "font-semibold text-warn" : "text-ok"}>{r.aperti}</td><td>{r.eseguitoDa}</td>
                  <td>{fmtDateTime(r.eseguitoIl)}</td>
                  <td><Link className="font-semibold text-brand hover:underline" href={`/presenze/esecuzioni/${r.id}`}>Apri</Link></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{somma(runs.map((r) => r.nAlert))}</td><td>{somma(runs.map((r) => r.aperti))}</td><td>{quanti(runs.length, "controllo", "controlli")}</td><td></td><td></td></tr></tfoot>
          </table>
        )}
      </section>
    </div>
  );
}
