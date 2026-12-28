"use client";

import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { LineeSerie, ScaricaExcel } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { addGiorni, numeroSettimana } from "@/domain/forecast/settimane";
import { conPreviste, insieme, SETTIMANE_PRIMA_FURGONI, type RigaServono } from "@/domain/forecast/furgoniAvanti";
import type { DatiFurgoniAvanti } from "@/lib/forecast/furgoniAvanti";
import { fraseFurgoniAvanti } from "./sintesi";

const sett = (d: string) => `sett. ${numeroSettimana(d)}`;
const num = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { useGrouping: "always" }));
const giorno = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

/**
 * Quanti furgoni serviranno, settimana per settimana (titolare 28/12/2026): la rotta massima di Amazon in uso, la stessa settimana di
 * un anno fa (fatta e prevista allora) e la stima da un anno fa, anche dove Amazon non arriva ancora. Segue la station scelta sopra.
 */
export function FurgoniAvanti({ dati, station, scelta, questa, ho, previste }: { dati: DatiFurgoniAvanti; station: string[]; /** null = tutte */ scelta: string | null; questa: string; ho: (ds: string) => number; /** rotta massima prevista da Amazon; null = non c'è */ previste: (ds: string, domenica: string) => number | null }) {
  const per = dati.station.filter((s) => station.includes(s.ds)).map((s) => ({ ds: s.ds, errore: s.errore, andamento: s.andamento, furgoni: dati.dopo ? dati.dopo[s.ds] ?? null : ho(s.ds), righe: conPreviste(s.righe, (w) => previste(s.ds, w)) }));
  const mie = scelta ? per.filter((s) => s.ds === scelta) : per;
  if (!mie.length) return null;
  const righe = insieme(mie.map((s) => s.righe)), future = righe.filter((r) => r.domenica >= questa);
  const somma = (xs: (number | null)[]) => (xs.every((x) => x !== null) ? xs.reduce<number>((a, x) => a + x!, 0) : null);
  const furgoni = somma(mie.map((s) => s.furgoni)), oggi = mie.reduce((a, s) => a + ho(s.ds), 0);
  const { risposta, dopo } = fraseFurgoniAvanti(mie, questa, sett);
  /** in quali station mancano, quella settimana: chi avanza in una station non copre un'altra */
  const mancano = (w: string) => mie.flatMap((s) => { const r = s.righe.find((x) => x.domenica === w); return r?.servono != null && s.furgoni !== null && r.servono > s.furgoni ? [{ ds: s.ds, n: r.servono - s.furgoni }] : []; });
  const avanza = (r: RigaServono) => (r.servono === null || furgoni === null ? null : furgoni - r.servono);
  const errori = mie.map((s) => s.errore).filter((x): x is number => x !== null), dove = scelta ?? "tutte le station insieme";
  const alta = (k: "previste" | "annoFa" | "annoFaPreviste" | "storico" | "servono") => { const v = future.map((r) => r[k]).filter((x): x is number => x !== null); return v.length ? Math.max(...v) : null; };
  const testoMancano = (w: string) => mancano(w).map((x) => `${x.ds} −${x.n}`).join(", ");
  const i0 = SETTIMANE_PRIMA_FURGONI;
  return (
    <section id="avanti" className="card flex scroll-mt-28 flex-col gap-3 p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">Quanti furgoni serviranno<Guida cosa="Quanti furgoni servono nel giorno più pieno (rotta massima) di ogni settimana, per i prossimi sei mesi." da="le rotte previste da Amazon, le fatture di un anno fa, l'elenco dei mezzi e il piano delle riconsegne" come="Dove Amazon ha scritto le rotte vale Amazon. Più avanti vale la stima: il giorno più pieno fatto un anno fa per l'andamento delle ultime otto settimane. Il cargo bike non conta, perché non usa un furgone. Per più station si somma il giorno più pieno di ognuna." perche="Per sapere per tempo se restituire furgoni o cercarne altri." /></h2>
      <p className="text-base"><b>{risposta}</b>{dopo && <> {dopo}</>}</p>
      <p className="text-sm text-ink-muted">Furgoni che possono uscire oggi, {dove}: <b className="text-ink">{num(oggi)}</b>. {dati.dopo ? <>Finite le riconsegne in programma: <b className="text-ink">{num(furgoni)}</b>. I conti qui usano questo numero, che toglie anche le riconsegne scadute senza un esito scritto.</> : "Il piano delle riconsegne non si legge adesso: i conti usano i furgoni di oggi."}</p>
      <LineeSerie descrizione={`Giorno più pieno, ${dove}: fatto, previsto da Amazon e un anno fa, settimana per settimana`} differenza={false} stimaDa={i0}
        periodi={righe.map((r, i) => ({ chiave: r.domenica, etichetta: i % 3 === 0 ? String(numeroSettimana(r.domenica)) : "", stretta: i % 6 === 0 ? String(numeroSettimana(r.domenica)) : "", nome: `${sett(r.domenica)}, dal ${giorno(r.domenica)} al ${giorno(addGiorni(r.domenica, 6))}`, nota: r.domenica < questa ? undefined : r.da === "storico" ? "Amazon non ha ancora scritto le rotte: vale la stima da un anno fa." : undefined }))}
        serie={[
          { nome: "Fatte", colore: COLORI.verde, valori: righe.map((r) => r.vera) },
          { nome: "Previste da Amazon", colore: COLORI.blu, valori: righe.map((r) => r.previste) },
          { nome: "Stima da un anno fa", colore: COLORI.arancio, valori: righe.map((r) => r.storico), tratteggio: true },
          { nome: "Fatte un anno fa", colore: "#8a95a5", valori: righe.map((r) => r.annoFa) },
        ]} />
      <p className="text-xs text-ink-muted">{errori.length ? `La stima da un anno fa, fatta quattro settimane prima, di solito sbaglia ${errori.length === 1 ? `del ${num(Math.round(errori[0]))}%` : `dal ${num(Math.round(Math.min(...errori)))}% al ${num(Math.round(Math.max(...errori)))}%, secondo la station`}.` : "Quanto sbaglia la stima da un anno fa qui non si può ancora misurare."}{!errori.length || errori.length === mie.length ? "" : ` Non si può ancora misurare a ${mie.filter((s) => s.errore === null).map((s) => s.ds).join(", ")}.`} Più si va avanti, meno è sicura.</p>
      <Esplodi dentro id="avanti-tabella" titolo="Settimana per settimana" riassunto={`Le prossime ${future.length} settimane, ${dove}`}>
        <div className="flex flex-col gap-3">
          <div className="overflow-x-auto"><table className="table-base text-sm [&_th>span]:whitespace-normal [&_th]:whitespace-normal [&_th]:align-bottom">
            <thead><tr>
              <ThSpiegato cosa="Settimana Amazon, da domenica a sabato." da="calendario">Settimana</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il giorno più pieno previsto da Amazon. Nella settimana in corso conta da oggi in avanti." come="Next con furgone, ritiri e giro Same day più grande dello stesso giorno. I ritiri che Amazon non ha ancora scritto sono stimati." da="i file di Amazon in uso">Previste da Amazon</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il giorno più pieno fatto davvero nella stessa settimana di un anno fa." come="52 settimane prima, così i giorni coincidono." da="le fatture Amazon">Fatte un anno fa</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il giorno più pieno che Amazon prevedeva un anno fa, la settimana prima." da="i file di Amazon di allora: nel sito cominciano a gennaio 2026">Previste un anno fa</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quante sarebbero guardando solo un anno fa." come="Fatte un anno fa per l'andamento: il giorno più pieno delle ultime otto settimane in fattura diviso quello delle stesse settimane di un anno fa." da="le fatture Amazon">Stima da un anno fa</ThSpiegato>
              <ThSpiegato className="text-right" cosa="I furgoni che servono: la previsione di Amazon, o la stima dove Amazon non arriva (*)." da="le colonne prima">Ne servono</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Furgoni meno quelli che servono. Con più station, sotto c'è dove mancano: chi avanza in una station non copre un'altra." da="l'elenco dei mezzi e il piano delle riconsegne">Ne avanzano</ThSpiegato>
            </tr></thead>
            <tbody>{future.map((r) => { const v = avanza(r), corte = mancano(r.domenica); return (
              <tr key={r.domenica}><td className="whitespace-nowrap font-semibold">{sett(r.domenica)}, dal {giorno(r.domenica)}</td><td className="text-right font-mono">{num(r.previste)}</td><td className="text-right font-mono">{num(r.annoFa)}</td><td className="text-right font-mono">{num(r.annoFaPreviste)}</td><td className="text-right font-mono">{num(r.storico)}</td>
                <td className="text-right font-mono font-bold">{num(r.servono)}{r.da === "storico" ? "*" : ""}</td>
                <td className={`text-right font-mono ${corte.length ? "bg-danger-soft font-bold text-danger" : ""}`}>{num(v)}{!scelta && corte.length > 0 && <span className="block text-xs font-normal">{testoMancano(r.domenica)}</span>}</td></tr>); })}</tbody>
            <tfoot><tr className="font-semibold"><td>La più alta</td><td className="text-right font-mono">{num(alta("previste"))}</td><td className="text-right font-mono">{num(alta("annoFa"))}</td><td className="text-right font-mono">{num(alta("annoFaPreviste"))}</td><td className="text-right font-mono">{num(alta("storico"))}</td><td className="text-right font-mono">{num(alta("servono"))}</td><td className="text-right font-mono">{num(furgoni === null || alta("servono") === null ? null : furgoni - alta("servono")!)}</td></tr></tfoot>
          </table></div>
          <p className="text-xs text-ink-muted">* Stima da un anno fa: Amazon non ha ancora scritto le rotte{scelta ? "" : " di tutte le station"}.</p>
          <p><ScaricaExcel file={`Furgoni che servono ${scelta ?? "tutte le station"}`} colonne={["Station", "Settimana", "Dal", "Previste da Amazon", "Fatte un anno fa", "Previste un anno fa", "Stima da un anno fa", "Ne servono", "Da dove viene", "Furgoni", "Ne avanzano"]}
            righe={mie.flatMap((s) => s.righe.filter((r) => r.domenica >= questa).map((r) => [s.ds, sett(r.domenica), `${giorno(r.domenica)}/${r.domenica.slice(0, 4)}`, r.previste, r.annoFa, r.annoFaPreviste, r.storico, r.servono, r.da === "amazon" ? "Amazon" : r.da ? "stima da un anno fa" : "—", s.furgoni, r.servono === null || s.furgoni === null ? null : s.furgoni - r.servono]))} /></p>
        </div>
      </Esplodi>
    </section>
  );
}
