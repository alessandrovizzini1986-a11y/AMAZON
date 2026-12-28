import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { COLORI } from "@/components/panoramica/colori";
import { durataScritta, hhmm } from "@/domain/gls/giornataTipo";
import { DIVERSI_MINUTI, scartoOrari, type GiornoGps, type TipoGps } from "@/domain/gls/gpsGiornata";
import { num, scartoScritto, corta } from "../sintesi";

/**
 * La giornata di un autista secondo la telematica, accanto al log scritto a mano. La disegna solo chi ha `gls.telematica`: per gli altri
 * il server non legge questi dati e questo pezzo non arriva alla pagina. Niente vie, niente luoghi, niente case.
 */
export function FasciaGps({ t, da, a }: { t: TipoGps; da: number; a: number }) {
  if (t.parte === null || t.rientra === null) return <p className="text-sm text-ink-muted">Nessun giro visto dalla telematica in questo periodo.</p>;
  return <div role="img" aria-label={`Telematica: in giro dalle ${hhmm(t.parte)} alle ${hhmm(t.rientra)}`} className="relative h-3 rounded-sm bg-surface"><span title={`Telematica: ${hhmm(t.parte)}–${hhmm(t.rientra)}`} className="absolute inset-y-0 rounded-sm" style={{ left: `${((t.parte - da) / (a - da)) * 100}%`, width: `${((t.rientra - t.parte) / (a - da)) * 100}%`, background: COLORI.verde }} /></div>;
}

export function Telematica({ gps, tipo, uscite }: { gps: GiornoGps[]; tipo: TipoGps; /** giorni in cui è uscito nel periodo */ uscite: number }) {
  const righe = gps.map((g) => { const s = scartoOrari(g); return { g, s, diverso: Math.abs(s.parte ?? 0) >= DIVERSI_MINUTI || Math.abs(s.rientra ?? 0) >= DIVERSI_MINUTI }; }).reverse();
  const confrontabili = righe.filter((x) => x.s.parte !== null || x.s.rientra !== null), diversi = righe.filter((x) => x.diverso), giorni = new Set(gps.map((g) => g.data)).size;
  if (!gps.length) return <section id="telematica" className="card scroll-mt-28 p-4 md:p-5"><h2 className="text-[19px] font-semibold">Cosa dice la telematica</h2><p className="mt-1 text-[15px]">Niente: nel periodo non ha guidato furgoni con la telematica, o non so quale targa era sua.</p></section>;
  const v: [string, string, string][] = [
    ["Chilometri al giorno", num(tipo.km), "di solito"], ["Al volante", durataScritta(tipo.guida === null ? null : Math.round(tipo.guida)), "al giorno"], ["Soste", num(tipo.soste), "di almeno 3 minuti, al giorno"],
    ["Sosta più lunga", durataScritta(tipo.sostaLunga === null ? null : Math.round(tipo.sostaLunga)), "di solito"], ["Motore acceso da fermo", durataScritta(tipo.fermoAcceso === null ? null : Math.round(tipo.fermoAcceso)), "al giorno"], ["Giorni visti", num(giorni), `in cui guidava un furgone con la telematica, su ${uscite} di lavoro`],
  ];
  return (
    <section id="telematica" className="card scroll-mt-28 p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">Cosa dice la telematica<Guida cosa="La stessa giornata vista dal furgone: quando parte e rientra davvero, quanti chilometri, quante soste." da="La telematica dei furgoni e la targa scritta nel log di GLS." come={`Partenza e rientro sono il primo e l'ultimo tratto di almeno un chilometro. Contano solo i giorni in cui quel furgone, nel log, è di un autista solo. «Diverso» = almeno ${DIVERSI_MINUTI} minuti di distanza dal log.`} perche="Il log è scritto a mano: qui si vede se torna. È un segnale da verificare, non una prova." /></h2>
      <p className="mt-1 text-[15px]">{!confrontabili.length ? "Nel log di quei giorni mancano gli orari di quella targa: non si possono confrontare." : diversi.length ? confrontabili.length === 1 ? `Nel solo giorno confrontato gli orari del log e quelli del furgone sono lontani almeno ${DIVERSI_MINUTI} minuti.` : `In ${diversi.length === 1 ? "un giorno" : `${diversi.length} giorni`} su ${confrontabili.length} gli orari del log e quelli del furgone sono lontani almeno ${DIVERSI_MINUTI} minuti.` : `Gli orari del log tornano con quelli del furgone ${confrontabili.length === 1 ? "nel solo giorno confrontato" : `in tutti i ${confrontabili.length} giorni confrontati`}.`}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">{v.map(([a, b, c]) => <div key={a} className="rounded-control bg-surface p-3"><dt className="text-[13px] font-semibold text-ink-muted">{a}</dt><dd className="text-[19px] font-bold tabular-nums">{b}</dd><dd className="text-xs text-ink-muted">{c}</dd></div>)}</dl>
      <div className="mt-4 overflow-x-auto"><table className="table-base text-[14px]" data-tabella="larga">
        <thead><tr><th>Giorno</th><th>Targa</th><ThSpiegato className="text-right" cosa="L'ora di partenza del furgone, e quanto è lontana da quella del log.">Parte</ThSpiegato><ThSpiegato className="text-right" cosa="L'ora di rientro del furgone, e quanto è lontana da quella del log.">Rientra</ThSpiegato><th className="text-right">Km</th><ThSpiegato className="text-right" cosa="Soste di almeno tre minuti durante il giro.">Soste</ThSpiegato><th>Torna?</th></tr></thead>
        <tbody>{righe.map(({ g, s, diverso }) => <tr key={`${g.data}${g.targa}`}><td className="whitespace-nowrap">{corta(g.data)}</td><td className="font-mono text-xs">{g.targa}</td><td className="text-right tabular-nums">{hhmm(g.parte)}<span className="block text-xs text-ink-muted" data-quota>{scartoScritto(s.parte)}</span></td><td className="text-right tabular-nums">{hhmm(g.rientra)}<span className="block text-xs text-ink-muted" data-quota>{scartoScritto(s.rientra)}</span></td><td className="text-right tabular-nums">{num(g.km)}</td><td className="text-right tabular-nums">{g.soste}</td><td className={`whitespace-nowrap font-semibold ${diverso ? "text-warn" : "text-ink-muted"}`}>{diverso ? "! diverso" : s.parte === null && s.rientra === null ? "—" : "✓ torna"}</td></tr>)}</tbody>
        <tfoot><tr className="font-semibold"><td colSpan={4}>Totale, {giorni === 1 ? "un giorno" : `${giorni} giorni`}</td><td className="text-right tabular-nums">{num(gps.reduce((t, g) => t + g.km, 0))}</td><td className="text-right tabular-nums">{num(gps.reduce((t, g) => t + g.soste, 0))}</td><td>{diversi.length ? `${diversi.length} da guardare` : confrontabili.length ? "tutto torna" : "nessun confronto"}</td></tr></tfoot>
      </table></div>
    </section>
  );
}
