"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { leggiLavoratori } from "@/domain/presenze/lavoratori";
import type { TrackingInput } from "@/domain/presenze/controlloSettimanale";
import { confrontaGiorni, NOME_TIPO, type GiornoAdecco, type GiornoDiverso, type TipoGiorno } from "@/domain/personale/oreAdecco";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { caricaOreAdecco } from "./mogAction";
import { diversi as diversiValori, quante, sommaDi } from "@/domain/righeTotale";

const h = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 2 });
const it = (s: string) => s.split("-").reverse().join("/");
const TIPI: TipoGiorno[] = ["PAGATO_NON_LAVORATO", "LAVORATO_NON_PAGATO", "ORE_DIVERSE", "EXTRA_DIVERSO"];
const TONO: Record<TipoGiorno, string> = { PAGATO_NON_LAVORATO: "badge-danger", LAVORATO_NON_PAGATO: "badge-warn", ORE_DIVERSE: "badge-warn", EXTRA_DIVERSO: "badge-info" };

/**
 * Ore pagate da Adecco (Report ore lavorate) contro il tracking STD del mese, giorno per giorno.
 * Il tracking è quello appena letto da Fine mese; le ore Adecco si leggono dal sito solo qui.
 */
export function BloccoAdecco({ mese, tracking }: { mese: string; tracking: TrackingInput[] }) {
  const [adecco, setAdecco] = useState<GiornoAdecco[] | null>(null);
  const [errore, setErrore] = useState(false);
  const [tipo, setTipo] = useState<TipoGiorno | "">("");
  const stations = useMemo(() => [...new Set(tracking.map((t) => t.station))].sort(), [tracking]);
  useEffect(() => { let vivo = true; caricaOreAdecco(mese, stations).then((d) => { if (vivo) setAdecco(d); }).catch(() => { if (vivo) setErrore(true); }); return () => { vivo = false; }; }, [mese, stations]);
  const [anno, mm] = mese.split("-").map(Number);
  const diversi = useMemo<GiornoDiverso[]>(() => (adecco?.length ? tracking.flatMap((t) => { try { return confrontaGiorni(leggiLavoratori(t.sheets, anno, mm).lavoratori, adecco, mese, t.station); } catch { return []; } }) : []), [adecco, tracking, mese, anno, mm]);
  const guida = <Guida cosa={"Giorno per giorno, i somministrati per cui le ore che Adecco paga non tornano con il tracking della station: giorni pagati senza ore nel tracking, giorni lavorati che Adecco non paga, ore diverse."} da={"il Report ore lavorate di Adecco (caricato in Costo del personale Amazon → Consuntivo) e il tracking STD del mese appena letto qui sopra"} come={"Persone abbinate per codice fiscale, poi per nome. Ore lavorate Adecco = Stipendio (nelle domeniche e nei festivi lavorati, la Maggiorazione al 50%); tracking = Standard: le ore di Accordo le paga l'azienda a parte, non Adecco, quindi non si confrontano e sono in una colonna a parte. Differenze sotto mezz'ora al giorno non contano. Ferie, malattia e permessi non fanno scattare il \"pagato non lavorato\": Adecco li paga a parte."} perche={"Per accorgersi subito se paghiamo giorni non lavorati (da contestare ad Adecco) o se manca il pagamento di giorni lavorati (il lavoratore reclamerà)."} />;
  const titolo = <h2 className="text-[19px] font-semibold">Ore pagate da Adecco contro il tracking STD{guida}</h2>;
  if (errore) return <section className="card p-4 text-sm">{titolo}<p className="text-warn">Non sono riuscito a leggere le ore Adecco. Riprova più tardi.</p></section>;
  if (!adecco) return <section className="card p-4 text-sm">{titolo}<p className="text-ink-muted">Leggo le ore Adecco…</p></section>;
  if (!adecco.length) return <section className="card p-4 text-sm">{titolo}<p className="text-ink-muted">Il Report ore lavorate di Adecco di {it(mese).slice(3)} non è ancora caricato: trascinalo in <Link className="underline" href="/costi/consuntivo">Costo del personale Amazon → Consuntivo</Link>.</p></section>;
  const visti = tipo ? diversi.filter((d) => d.tipo === tipo) : diversi;
  const ore = (t: TipoGiorno) => diversi.filter((d) => d.tipo === t).reduce((s, d) => s + Math.abs(d.differenza), 0);
  return (
    <Esplodi id="ore-adecco" titolo="Ore pagate da Adecco contro il tracking STD" riassunto={diversi.length ? <b>{diversi.length} {diversi.length === 1 ? "giorno non torna" : "giorni non tornano"}</b> : "Nessuna differenza."}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-muted">I giorni in cui le ore che Adecco paga non sono quelle del tracking.{guida}</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {TIPI.map((t) => (
            <button key={t} type="button" onClick={() => setTipo(tipo === t ? "" : t)} className={`rounded-control border p-3 text-left ${tipo === t ? "border-brand bg-brand-light" : "border-line"}`}>
              <div className="text-xs text-ink-muted">{NOME_TIPO[t]}</div>
              <div className="text-xl font-semibold tabular-nums">{diversi.filter((d) => d.tipo === t).length} giorni</div>
              <div className="text-xs text-ink-muted tabular-nums">{h(Math.round(ore(t)))} h</div>
            </button>
          ))}
        </div>
        {!diversi.length ? <p className="text-sm text-ok">Nessuna differenza: le ore pagate da Adecco tornano con il tracking.</p> : (
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Station</th><th>Lavoratore</th><th>Giorno</th><th>Cosa</th><th className="text-right">Tracking h</th><th className="text-right">Adecco h</th><th className="text-right">Differenza h</th><th className="text-right">Accordo nel tracking h</th></tr></thead>
            <tbody>{visti.sort((a, b) => a.station.localeCompare(b.station) || a.nome.localeCompare(b.nome) || a.giorno.localeCompare(b.giorno)).map((d) => (
              <tr key={`${d.cf}|${d.nome}|${d.giorno}`}>
                <td>{d.station}</td><td>{d.nome}</td><td>{it(d.giorno)}</td><td><span className={TONO[d.tipo]}>{NOME_TIPO[d.tipo]}</span></td>
                <td className="text-right font-mono">{h(d.tracking.lavoro + d.tracking.straord + d.tracking.suppl)}</td>
                <td className="text-right font-mono">{h(d.adecco.lavoro + d.adecco.straord + d.adecco.suppl)}</td>
                <td className="text-right font-mono">{d.differenza > 0 ? "+" : ""}{h(d.differenza)}</td>
                <td className="text-right font-mono text-ink-muted">{d.accordo ? h(d.accordo) : ""}</td>
              </tr>
            ))}</tbody>
            {visti.length > 0 && (() => { const ore = (x: { lavoro: number; straord: number; suppl: number }) => x.lavoro + x.straord + x.suppl, due = (x: number) => Math.round(x * 100) / 100, dif = due(sommaDi(visti, (d) => d.differenza)), acc = due(sommaDi(visti, (d) => d.accordo)); return (
              <tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(diversiValori(visti, (d) => d.cf || d.nome), "persona", "persone")}</td><td>{quante(visti.length, "giorno", "giorni")}</td><td></td><td className="text-right font-mono">{h(due(sommaDi(visti, (d) => ore(d.tracking))))}</td><td className="text-right font-mono">{h(due(sommaDi(visti, (d) => ore(d.adecco))))}</td><td className="text-right font-mono">{dif > 0 ? "+" : ""}{h(dif)}</td><td className="text-right font-mono text-ink-muted">{acc ? h(acc) : ""}</td></tr></tfoot>); })()}
          </table></div>
        )}
        <p className="text-xs text-ink-muted">Tocca un riquadro per vedere solo quel tipo. Differenza positiva = Adecco paga più ore del tracking.</p>
      </div>
    </Esplodi>
  );
}
