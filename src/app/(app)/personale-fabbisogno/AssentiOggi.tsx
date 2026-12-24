import Link from "next/link";
import { Guida } from "@/components/Guida";
import { oggiRoma } from "@/lib/compliance/dati";
import { assentiOggi } from "@/lib/personale/certificati";
import { fraseAssenti, STATION_CERTIFICATI } from "@/domain/personale/certificati";

const it = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

/**
 * Chi è in malattia oggi, station per station, dal registro dei certificati (titolare 19/12/2026). È un'informazione
 * accanto ai conti di questa pagina: le persone necessarie e disponibili non cambiano. Se il registro non c'è o è fermo
 * da giorni lo dice, e non mostra un numero che sembrerebbe completo.
 */
export async function AssentiOggi() {
  const oggi = oggiRoma();
  const a = await assentiOggi(oggi).catch(() => null);
  const guida = <Guida cosa="le persone delle nostre station con un certificato di malattia in corso oggi, e quante rientrano entro tre giorni" da="il registro dei certificati di malattia (Malattie e infortuni → Certificati di malattia)" come="per ogni persona vale l'ultimo certificato che copre oggi; «rientrano» = il certificato finisce entro tre giorni (può arrivare una continuazione)" perche="le persone «in forza» di questa pagina comprendono chi oggi è in malattia: qui vedi quante ne mancano davvero adesso" />;
  if (!a) return (
    <section className="card p-4 text-sm text-ink-muted md:p-5">
      <h2 className="text-[17px] font-semibold text-ink">In malattia oggi{guida}</h2>
      <p className="mt-1">Il registro dei certificati di malattia non è ancora caricato: <Link className="font-semibold text-brand underline" href="/personale-assenze/certificati#carica">caricalo qui</Link>.</p>
    </section>
  );
  const tra3 = new Date(Date.parse(oggi + "T12:00:00Z") + 3 * 864e5).toISOString().slice(0, 10);
  const st = STATION_CERTIFICATI.map((s) => ({ s, n: a.assenti.filter((x) => x.station === s).length, r: a.assenti.filter((x) => x.station === s && x.fino && x.fino <= tra3).length }));
  return (
    <section id="malattia-oggi" className="card scroll-mt-4 p-4 md:p-5">
      <h2 className="text-[17px] font-semibold">In malattia oggi{a.fresco ? "" : ": il registro è fermo"}{guida}</h2>
      {a.fresco && <p className="mt-1 text-sm" data-risposta>{fraseAssenti(a.assenti.length, a.finoAl, oggi)}</p>}
      {!a.fresco && <p className="mt-1 rounded-control border border-warn/40 bg-warn-soft p-2 text-sm">Il registro dei certificati arriva al {it(a.finoAl)} ({a.giorni} giorni fa): i numeri qui sotto sono incompleti. <Link className="font-semibold text-brand underline" href="/personale-assenze/certificati#carica">Carica il file più recente</Link>.</p>}
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        {st.map((x) => <li key={x.s} className="flex items-baseline gap-2"><b className="w-11">{x.s}</b><span className="text-[17px] font-bold tabular-nums">{x.n}</span>{x.r > 0 && <span className="text-xs text-ink-muted">{x.r} rientr{x.r === 1 ? "a" : "ano"} entro 3 giorni</span>}</li>)}
      </ul>
      <p className="mt-2 text-sm"><Link className="font-semibold text-brand underline" href="/personale-assenze/certificati#oggi">Vedi chi sono e fino a quando</Link> · registro al {it(a.finoAl)}</p>
    </section>
  );
}
