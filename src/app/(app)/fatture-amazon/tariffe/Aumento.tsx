import { Guida } from "@/components/Guida";
import { SegnaCaso } from "@/components/SegnaCaso";
import { ThSpiegato } from "@/components/ThSpiegato";
import { AUMENTO, casiAumento, daChiedere, DOMANDA_AMAZON, fraseAumento, mancanoIPrimiDue, testoAumento, type EsitoAumento, type StatoAumento } from "@/domain/fatture/aumento";
import type { StatoCaso } from "@/domain/casi";
import { sommaDi } from "@/domain/righeTotale";
import { Copia } from "./Copia";

const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const num = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" });
const gg = (d: string) => d.split("-").reverse().join("/");
const STATO: Record<StatoAumento, { testo: string; stile: string }> = {
  PRIMA: { testo: "aspetto le fatture di gennaio", stile: "text-ink-muted" },
  ASPETTA: { testo: "arretrato in arrivo", stile: "text-ink-muted" },
  GIUSTO: { testo: "✓ pagato giusto", stile: "text-ok" },
  CHIEDI: { testo: "da chiarire con Amazon", stile: "text-warn" },
  MANCA: { testo: "manca: da contestare", stile: "text-danger" },
};
const SICUREZZA = { SCRITTA: "scritto da Amazon", UGUALE: "da confermare: finora ha avuto lo stesso prezzo", VISTA: "visto in fattura" } as const;

/** L'aumento annunciato: cosa ha promesso Amazon, cosa ha pagato, cosa chiedere. Regole in `src/domain/fatture/aumento.ts`. */
export function Aumento({ e, solo, casi, segna }: { e: EsitoAumento; solo: string | null; casi: Record<string, StatoCaso>; segna: boolean }) {
  const std = e.voci.find((v) => v.sicurezza === "SCRITTA");
  const st = solo ? e.station.filter((s) => s.ds === solo) : e.station;
  const frase = fraseAumento({ ...e, station: st, iniziato: st.some((s) => s.stato !== "PRIMA") });
  const aperti = casiAumento({ ...e, station: st });
  const nonDetto = !e.iniziato || st.some((s) => s.primiDue > 0);
  return (
    <section id="aumento" className="card scroll-mt-28 space-y-4 p-4 md:p-5">
      <div className="space-y-1">
        <h2 className="text-[19px] font-semibold">Amazon paga l&apos;aumento di gennaio 2027?<Guida cosa="Quello che Amazon ha promesso contro quello che ha pagato, station per station." da="le fatture Amazon e i prezzi scritti in Configurazione" come="Per ogni rotta dal 1° gennaio: prezzo nuovo meno prezzo pagato. Poi si toglie l'arretrato ricevuto. Sotto i 5 € per station è un arrotondamento." perche="Il controllo di sempre confronta le station tra loro: se Amazon sbaglia in tutte, non se ne accorge." /></h2>
        <p className={`text-[17px] font-semibold ${/^No\./.test(frase) ? "text-danger" : /^Quasi/.test(frase) ? "text-warn" : ""}`}>{frase}</p>
        {std && <p className="text-sm">La rotta standard da 7h48 passa da {eur(std.vecchio)} € a <b>{eur(std.nuovo)} €</b>: {eur(std.nuovo - std.vecchio)} € in più, {((std.nuovo / std.vecchio - 1) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%.</p>}
      </div>

      <ol className="grid gap-2 text-sm sm:grid-cols-3">
        <li className="rounded-control bg-surface-sunken p-3"><b className="block">Dal 1° gennaio</b>Il prezzo nuovo ci spetta, ma in fattura c&apos;è ancora quello vecchio.</li>
        <li className="rounded-control bg-surface-sunken p-3"><b className="block">Settimana 3, dal 17 gennaio</b>In fattura deve esserci il prezzo nuovo.</li>
        <li className="rounded-control bg-surface-sunken p-3"><b className="block">Settimana 6, dal 7 al 13 febbraio</b>Deve arrivare l&apos;arretrato delle settimane 1 e 2.</li>
      </ol>

      {nonDetto && (
        <div className="space-y-2 rounded-control border border-warn bg-warn-soft p-3 text-sm">
          <p><b>L&apos;1 e il 2 gennaio rischiano di restare fuori.</b> La settimana 1 di Amazon comincia domenica 3. L&apos;aumento però vale dal 1° gennaio: il sito conta anche quei due giorni.</p>
          <Copia titolo="Domande da mandare ad Amazon" testo={DOMANDA_AMAZON} />
        </div>
      )}

      {e.iniziato && (
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead><tr>
              <ThSpiegato cosa="La station (DVN5 e DVN6 stanno in DVN1, DLZ3 in DLZ2)." da="le fatture">Station</ThSpiegato>
              <ThSpiegato cosa="A che punto siamo." come="L'arretrato è atteso quando le fatture arrivano al 13 febbraio, o appena ne arriva una parte.">Com&apos;è</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanto chiedere ad Amazon adesso." come="Dovuto − ricevuto, più le rotte al prezzo vecchio. L'arretrato conta solo da quando doveva arrivare.">Da chiedere €</ThSpiegato>
              <ThSpiegato cosa="Ultimo giorno di rotte in fattura." da="le fatture">Fatture fino al</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte dal 1° gennaio che prendono l'aumento." da="le fatture">Rotte</ThSpiegato>
              <ThSpiegato className="text-right" cosa={`Quanto ci spetta per i giorni dal 1° al 16 gennaio (dal ${gg(AUMENTO.dal)}).`} come="(Prezzo nuovo − prezzo pagato) × rotte." da="le fatture">Arretrato dovuto €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanto è arrivato." come="Righe «Adeguamento retroattivo» e correzioni di prezzo delle stesse rotte." da="le fatture">Ricevuto €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte ancora al prezzo vecchio dal 17 gennaio in poi." come="(Prezzo nuovo − prezzo pagato) × rotte." da="le fatture">Prezzo vecchio dopo €</ThSpiegato>
            </tr></thead>
            <tbody>
              {st.map((s) => (
                <tr key={s.ds}>
                  <td className="font-semibold">{s.ds}</td>
                  <td className={`min-w-[150px] ${STATO[s.stato].stile}`}>{STATO[s.stato].testo}{daChiedere(s) > 0 && mancanoIPrimiDue(s) && <span className="block text-xs">mancano proprio l&apos;1 e il 2 gennaio</span>}</td>
                  <td className="text-right font-mono font-semibold">{daChiedere(s) ? eur(daChiedere(s)) : "—"}</td>
                  <td className="whitespace-nowrap">{s.fattureFinoAl ? gg(s.fattureFinoAl) : "—"}</td>
                  <td className="text-right font-mono">{s.fattureFinoAl ? num(s.rotte) : "—"}</td>
                  <td className="text-right font-mono">{s.fattureFinoAl ? eur(s.dovuto) : "—"}{s.altre > 0 && <span className="block text-xs text-ink-muted" data-quota>{eur(s.altre)} da confermare</span>}</td>
                  <td className="text-right font-mono">{s.ricevuto ? eur(s.ricevuto) : "—"}</td>
                  <td className="text-right font-mono">{s.mancaSotto ? eur(s.mancaSotto) : "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold">
              <td>Totale</td><td></td>
              <td className="text-right font-mono">{eur(sommaDi(st, daChiedere))}</td>
              <td></td>
              <td className="text-right font-mono">{num(sommaDi(st, (s) => s.rotte))}</td>
              <td className="text-right font-mono">{eur(sommaDi(st, (s) => s.dovuto))}</td>
              <td className="text-right font-mono">{eur(sommaDi(st, (s) => s.ricevuto))}</td>
              <td className="text-right font-mono">{eur(sommaDi(st, (s) => s.mancaSotto))}</td>
            </tr></tfoot>
          </table>
        </div>
      )}

      {aperti.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold">Cosa mandare ad Amazon</h3>
          {st.filter((s) => aperti.some((c) => c.ds === s.ds)).map((s) => (
            <div key={s.ds} className="space-y-2 rounded-control border border-line p-3">
              <Copia titolo={`${s.ds}: testo pronto, ${eur(daChiedere(s))} €`} testo={testoAumento(s, e.voci)} />
              {segna && aperti.filter((c) => c.ds === s.ds).map((c) => <div key={c.chiave} className="flex flex-wrap items-center gap-2 text-sm"><span>{c.cosa}: {eur(c.euro)} €</span><SegnaCaso controllo="AUMENTO" chiave={c.chiave} titolo={`${c.ds}: ${c.cosa}`} stato={casi[c.chiave]} domanda="Cosa hai fatto? (per esempio: mandato ad Amazon il…)" /></div>)}
            </div>
          ))}
        </div>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-brand">Quali rotte aumentano ({e.voci.length})</summary>
        <p className="mt-2 text-ink-muted">Amazon ha scritto solo il prezzo della rotta standard. Le altre rotte da 7h48 finora hanno avuto lo stesso prezzo: per il sito aumentano anche loro, ma va confermato. Se un&apos;altra rotta sale dalla settimana 3, il sito la aggiunge da solo.</p>
        <ul className="mt-2 space-y-1">{e.voci.map((v) => <li key={v.voce}>{v.voce}: da {eur(v.vecchio)} a <b>{eur(v.nuovo)} €</b> <span className="text-ink-muted">({SICUREZZA[v.sicurezza]})</span></li>)}</ul>
      </details>
    </section>
  );
}
