"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SelettoreMese } from "@/components/SelettoreMese";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import type { SheetGrid } from "@/domain/presenze/grid";
import { controlloFineMese, type EsitoFineMese } from "@/domain/presenze/controlloFineMese";
import { esitiPerStation, fraseStation, fraseTutte, fraseUltimo, meseDaControllare, type EsitoStation } from "@/domain/presenze/zucchettiOps";
import { ddmm } from "@/domain/presenze/messaggi";
import { STATIONS, type Station } from "@/domain/presenze/regole";
import { etichettaMese } from "@/lib/mesi";
import { caricaDatiMese } from "@/lib/presenze/carica";
import { scarica } from "@/lib/presenze/excelUtil";
import { erroreLeggendo } from "@/lib/erroreClient";
import { registraControlloZucchetti } from "./opsActions";

const oggiIso = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const n2 = (x: number) => (Math.round(x * 100) / 100).toLocaleString("it-IT", { useGrouping: "always" });
const elenco = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const somma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/**
 * Il controllo di fine mese con Zucchetti per un operations (titolare 22/12/2026): le ore del tracking dei dipendenti
 * contro il cartellino di Zucchetti, giorno per giorno, solo per le sue station. Stesso conto dell'ufficio
 * (`controlloFineMese`); i file si leggono nel browser. Niente MOG, niente ore per le buste, niente esecuzioni da salvare:
 * quelle restano dell'ufficio, e le sue azioni a un operations non rispondono.
 */
export function FineMeseOps({ stations, ultimo = null }: { stations: string[]; /** com'è andato l'ultimo controllo sulle sue station, già scritto dal server */ ultimo?: string | null }) {
  const [mese, setMese] = useState(() => meseDaControllare(oggiIso()));
  const [stato, setStato] = useState("");
  const [avvisi, setAvvisi] = useState<string[]>([]);
  const [esito, setEsito] = useState<{ e: EsitoFineMese; righe: EsitoStation[]; mese: string } | null>(null);
  const [lavoro, setLavoro] = useState(false);
  /** l'ultimo controllo fatto in questa pagina: da allora vale questo, non quello letto all'apertura */
  const [fatto, setFatto] = useState<string | null>(null);
  const router = useRouter();

  const esegui = async () => {
    setLavoro(true); setAvvisi([]); setEsito(null);
    try {
      const dati = await caricaDatiMese(mese, setStato);
      // solo le sue station, anche se in questo computer ci sono altri file
      const mio = <T extends { station: string }>(xs: T[]) => xs.filter((x) => stations.includes(x.station));
      const map = (tipo: "SIC" | "STD") => Object.fromEntries(mio(dati.tracking).filter((t) => t.tipo === tipo).map((t) => [t.station, t.sheets])) as Partial<Record<Station, SheetGrid[]>>;
      const sic = map("SIC");
      const zuc = Object.fromEntries(mio(dati.zucchetti).map((z) => [z.station, z.sheets])) as Partial<Record<Station, SheetGrid[]>>;
      setStato("Confronto in corso…");
      await new Promise((r) => setTimeout(r, 0));
      const e = controlloFineMese({ trackingSic: sic, trackingStd: map("STD"), zucchetti: zuc, anno: Number(mese.slice(0, 4)), mese: Number(mese.slice(5, 7)) });
      const righe = esitiPerStation(e, stations, { tracking: Object.keys(sic), zucchetti: Object.keys(zuc) });
      setAvvisi(dati.avvisi.filter((a) => (stations.some((s) => a.startsWith(`${s} `)) || !STATIONS.some((s) => a.startsWith(`${s} `))) && !a.includes("uso i pacchi del portale Amazon")));
      setEsito({ e, righe, mese }); setStato("");
      const adesso = new Date();
      setFatto(fraseUltimo({ il: adesso.toISOString(), mese, righe, fuori: [] }, adesso.toLocaleDateString("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "numeric" }), etichettaMese(mese).toLowerCase()));
      // resta scritto che il controllo è stato fatto e com'è andato (solo conteggi): se non riesce, il controllo vale lo stesso
      void registraControlloZucchetti({ mese, stations: righe.map((r) => ({ station: r.station as Station, torna: r.torna, giorniDiversi: r.giorniDiversi, soloTracking: r.soloTracking, soloZucchetti: r.soloZucchetti })) }).then(() => router.refresh()).catch(() => undefined);
    } catch (e) {
      setAvvisi([erroreLeggendo(e)]); setStato("");
    } finally {
      setLavoro(false);
    }
  };

  const excel = async () => { if (esito) await scarica((await import("@/lib/presenze/excelFineMese")).excelFineMese(esito.e), `Controllo_Zucchetti_${esito.mese}.xlsx`); };

  const righe = esito?.righe ?? [];
  const fatte = righe.filter((r) => r.torna !== null);
  const delta = esito ? esito.e.delta : [], soli = esito ? esito.e.nonAbbinati : [];
  const nomeMese = etichettaMese(mese).toLowerCase();
  const tutte = fraseTutte(righe, etichettaMese(esito?.mese ?? mese).toLowerCase());
  const quanti = (q: number, uno: string, tanti: string) => `${q} ${q === 1 ? uno : tanti}`;

  if (!stations.length) return <p className="card p-5 text-sm text-warn">Alla tua utenza non è ancora stata assegnata una station: scrivilo in «Richieste modifica».</p>;

  return (
    <div className="flex flex-col gap-4">
      {!esito && (fatto ?? ultimo) && <p className="text-[15px] font-semibold text-ink">{fatto ?? ultimo}</p>}
      <section data-tour="ops-zucchetti" className="card flex flex-col gap-3 p-4 md:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <SelettoreMese value={mese} onChange={(m) => { setMese(m); setEsito(null); setAvvisi([]); }} />
          <button type="button" className="btn-primary h-11 w-full sm:ml-auto sm:w-auto" onClick={esegui} disabled={lavoro || !mese}>{lavoro ? "Controllo in corso…" : "Fai il controllo"}</button>
        </div>
        <p className="text-sm text-ink-muted">Servono, per {elenco(stations)}: il tracking dei dipendenti di {nomeMese} e l&apos;export Zucchetti dello stesso mese. Si caricano in <Link href={`/presenze/archivio?mese=${mese}`} className="font-semibold text-brand underline">Archivio file</Link>.</p>
        {stato && <p className="text-sm text-ink-muted" aria-live="polite">{stato}</p>}
      </section>

      {avvisi.length > 0 && <ul className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">{avvisi.map((a, i) => <li key={i}>• {a}</li>)}</ul>}

      {esito && (
        <>
          <section className="card p-4 md:p-5" aria-live="polite">
            <h2 className="text-[19px] font-semibold">Torna tutto con Zucchetti?<Guida
              cosa="Per ogni tua station, se le ore del tracking dei dipendenti e quelle del cartellino Zucchetti sono uguali, giorno per giorno."
              da="Il tracking dei dipendenti e l'export Zucchetti del mese, caricati in Archivio file. I file si leggono in questo computer."
              come="Le persone si abbinano per matricola e, se non basta, per nome. Per ogni persona e giorno: ore del tracking (lavoro e assenze) meno ore di Zucchetti. Torna tutto quando non c'è nessun giorno diverso e nessuna persona che compare da una parte sola."
              perche="Le buste si fanno con Zucchetti: una differenza qui diventa una busta sbagliata." /></h2>
            <p className={`mt-1 text-[15px] font-semibold ${tutte.tono === "ok" ? "text-ok" : tutte.tono === "no" ? "text-danger" : "text-warn"}`}>{tutte.testo}</p>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {righe.map((r) => (
                <li key={r.station} className={`rounded-control border p-3 text-sm ${r.torna === null ? "border-warn bg-warn-soft" : r.torna ? "border-line" : "border-danger bg-danger-soft"}`}>
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2"><span className="text-[17px] font-semibold">{r.station}</span>{r.torna === null ? <span className="font-semibold text-warn">manca un file</span> : r.torna ? <span className="badge-ok">torna</span> : <span className="font-semibold text-danger">non torna</span>}</p>
                  <p className="mt-1">{fraseStation(r)}</p>
                  {r.torna !== null && <p className="mt-1 text-[13px] text-ink-muted">Ore del mese: {n2(r.oreTracking)} nel tracking, {n2(r.oreZucchetti)} su Zucchetti.</p>}
                  {r.torna === null && <p className="mt-1"><Link href={`/presenze/archivio?mese=${esito.mese}`} className="font-semibold text-brand underline">Caricalo in Archivio file</Link></p>}
                </li>
              ))}
            </ul>
            {fatte.length > 0 && <p className="mt-3"><button type="button" className="btn-secondary h-10" onClick={excel}>Scarica in Excel</button></p>}
          </section>

          {delta.length > 0 && (
            <section id="giorni-diversi" className="card scroll-mt-28 overflow-x-auto p-4 md:p-5">
              <h2 className="mb-1 text-[19px] font-semibold">Giorni con ore diverse ({delta.length})<Guida
                cosa="I giorni in cui le ore del tracking e quelle di Zucchetti non sono uguali, persona per persona."
                da="Il tracking dei dipendenti e l'export Zucchetti del mese."
                come="Differenza = ore del tracking (lavoro e assenze) meno ore di Zucchetti. «Manca su Zucchetti» = ore solo nel tracking; «manca su tracking» = ore solo su Zucchetti."
                perche="Ogni riga va sistemata da una delle due parti prima della chiusura del mese." /></h2>
              <p className="mb-3 text-sm text-ink-muted">Per ogni riga guarda quale dei due è sbagliato. Se è il tracking, correggilo e ricaricalo. Se è Zucchetti, correggilo lì e carica l&apos;export nuovo. Poi rifai il controllo.</p>
              <table className="table-base text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="La station del tracking.">Station</ThSpiegato>
                  <ThSpiegato cosa="La persona, come è scritta nel tracking.">Lavoratore</ThSpiegato>
                  <ThSpiegato cosa="Il giorno in cui le ore non sono uguali.">Giorno</ThSpiegato>
                  <ThSpiegato cosa="Le ore scritte nel tracking per quel giorno." come="Ore di lavoro più ore di assenza (ferie, permessi, malattia…).">Ore tracking</ThSpiegato>
                  <ThSpiegato cosa="Le ore del cartellino Zucchetti per quel giorno." da="La riga TOTALE dell'export Zucchetti.">Ore Zucchetti</ThSpiegato>
                  <ThSpiegato cosa="Di quanto il tracking supera Zucchetti (con il meno: è Zucchetti ad averne di più)." come="Ore tracking meno ore Zucchetti.">Differenza</ThSpiegato>
                  <ThSpiegato cosa="Da che parte mancano le ore.">Cosa non torna</ThSpiegato>
                  <ThSpiegato cosa="Le voci del tracking che fanno le ore di quel giorno.">Voci del tracking</ThSpiegato>
                </tr></thead>
                <tbody>
                  {delta.map((d, i) => (
                    <tr key={i}>
                      <td className="font-mono">{d.station}</td><td className="font-semibold">{d.lavoratore}</td><td>{d.giorno} {ddmm(d.data)}</td>
                      <td>{n2(d.oreTracking)}</td><td>{n2(d.oreZucchetti)}</td><td className={`font-bold ${d.delta > 0 ? "text-danger" : "text-warn"}`}>{d.delta > 0 ? "+" : ""}{n2(d.delta)}</td><td>{d.lettura}</td><td className="text-ink-muted">{d.vociTracking}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td><td>{quanti(new Set(delta.map((d) => `${d.station}|${d.matricola}`)).size, "persona", "persone")}</td><td>{quanti(delta.length, "giorno", "giorni")}</td><td>{n2(somma(delta.map((d) => d.oreTracking)))}</td><td>{n2(somma(delta.map((d) => d.oreZucchetti)))}</td><td>{n2(somma(delta.map((d) => d.delta)))}</td><td></td><td></td></tr></tfoot>
              </table>
            </section>
          )}

          {soli.length > 0 && (
            <section id="non-abbinati" className="card scroll-mt-28 overflow-x-auto p-4 md:p-5">
              <h2 className="mb-1 text-[19px] font-semibold">Persone che ci sono da una parte sola ({soli.length})<Guida
                cosa="Chi compare solo nel tracking o solo su Zucchetti."
                da="Il tracking dei dipendenti e l'export Zucchetti del mese."
                come="Le persone si abbinano per matricola e, se non basta, per nome. Chi resta fuori finisce qui, con le sue ore del mese."
                perche="Chi non è abbinato non viene confrontato: può essere un nuovo assunto, un cessato, o un nome o una matricola scritti in modo diverso." /></h2>
              <p className="mb-3 text-sm text-ink-muted">Di solito è una matricola o un nome scritti in modo diverso, un nuovo assunto non ancora su Zucchetti o un cessato rimasto in un file.</p>
              <table className="table-base text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="La station del file in cui la persona compare.">Station</ThSpiegato>
                  <ThSpiegato cosa="In quale dei due file c'è.">Dove c&apos;è</ThSpiegato>
                  <ThSpiegato cosa="La matricola scritta in quel file.">Matricola</ThSpiegato>
                  <ThSpiegato cosa="Il nome scritto in quel file.">Lavoratore</ThSpiegato>
                  <ThSpiegato cosa="Le ore del mese di quella persona nel file in cui compare.">Ore del mese</ThSpiegato>
                  <ThSpiegato cosa="Cosa ha visto il sito.">Nota</ThSpiegato>
                </tr></thead>
                <tbody>{soli.map((x, i) => <tr key={i}><td className="font-mono">{x.station}</td><td>{x.fonte === "TRACKING" ? "solo nel tracking" : "solo su Zucchetti"}</td><td className="font-mono">{x.matricola}</td><td className="font-semibold">{x.lavoratore}</td><td>{n2(x.oreMese)}</td><td className="text-ink-muted">{x.nota}</td></tr>)}</tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td><td>{quanti(soli.length, "persona", "persone")}</td><td></td><td></td><td>{n2(somma(soli.map((x) => x.oreMese)))}</td><td></td></tr></tfoot>
              </table>
            </section>
          )}
        </>
      )}

      <Esplodi id="come" titolo="Come si fa e come si legge" riassunto="Quando farlo, quali file servono, cosa fare se non torna.">
        <div className="flex flex-col gap-2 text-sm">
          <p><b>Quando.</b> A fine mese, dopo la verifica dei tracking: entro il primo del mese dopo deve tornare tutto.</p>
          <p><b>Quali file.</b> Il tracking dei dipendenti del mese (lo stesso della verifica) e l&apos;export di Zucchetti di quella station per lo stesso mese. L&apos;export va caricato con il nome con cui esce da Zucchetti («Amazon_anno_mese_città…»): è da lì che il sito capisce station e mese.</p>
          <p><b>Se non torna.</b> Ogni riga dice persona, giorno e ore delle due parti. Correggi quello sbagliato, ricarica il file e rifai il controllo: quando non resta nessuna riga, torna tutto.</p>
          <p><b>I somministrati</b> non sono su Zucchetti: qui si controllano solo i dipendenti.</p>
        </div>
      </Esplodi>
    </div>
  );
}
