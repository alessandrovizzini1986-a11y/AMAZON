import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { caricoScadenze, SETTIMANE_CARICO } from "@/lib/carico";
import { NOME_TIPO, riassuntoCarico, SOGLIE_CARICO, type TipoScadenza } from "@/domain/carico";

const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const TIPI: TipoScadenza[] = ["std", "sic", "compliance", "mezzi"];
const HREF: Record<TipoScadenza, string> = { std: "/personale-buste?scheda=organico#std", sic: "/personale-buste?scheda=organico", compliance: "/compliance", mezzi: "/vehicles#scadenze" };

/** Carico delle scadenze delle prossime settimane, con i colli di bottiglia (prompt «sito intelligente», fase 3), in una sezione chiusa. Solo super admin. */
export async function CaricoSettimane() {
  const c = await caricoScadenze().catch(() => null);
  const riassunto = c && riassuntoCarico(c.righe);
  if (!c || !riassunto) return null;
  return (
    <Esplodi id="carico" titolo={`Carico delle prossime ${SETTIMANE_CARICO} settimane`} riassunto={<>{riassunto.testo}{riassunto.avviso && <span className="font-semibold text-warn"> {riassunto.avviso}</span>}</>}>
      <p className="mb-3 text-sm text-ink-muted">Quante scadenze cadono in ogni settimana, tipo per tipo.<Guida cosa="Quante scadenze cadono in ogni settimana, per tipo, e quali settimane sono colli di bottiglia." da="file dell'agenzia «Query STD-SL», file HR dell'organico, documenti da mandare ad Amazon, schede dei mezzi" come={`Si contano le date di fine dei contratti STD, di scadenza dei contratti a termine SIC, di scadenza sul portale dei documenti Compliance ancora da caricare e di bollo, revisione e assicurazione. Collo di bottiglia = almeno ${SOGLIE_CARICO.minimo} scadenze e almeno ${SOGLIE_CARICO.fattore} volte la media delle settimane (soglie proposte).`} perche="Per vedere prima le settimane piene e anticipare il lavoro." /></p>
      <table className="table-base text-sm">
        <thead><tr>
          <ThSpiegato cosa="Il tipo di scadenza.">Cosa</ThSpiegato>
          {c.settimane.map((w) => <ThSpiegato key={w} className="text-right" cosa={`Settimana Amazon dal ${gm(w)}.`}>{gm(w)}</ThSpiegato>)}
        </tr></thead>
        <tbody>
          {TIPI.filter((t) => c.righe.some((r) => r.perTipo[t])).map((t) => (
            <tr key={t}><td><a className="text-brand underline" href={HREF[t]}>{NOME_TIPO[t]}</a></td>{c.righe.map((r) => <td key={r.settimana} className="text-right font-mono">{r.perTipo[t] || "—"}</td>)}</tr>
          ))}
          <tr className="font-semibold"><td>Totale</td>{c.righe.map((r) => <td key={r.settimana} className={`text-right font-mono ${r.collo ? "bg-warn-soft text-warn" : ""}`} title={r.collo ? "Collo di bottiglia: molte più scadenze del solito" : undefined}>{r.totale}{r.collo ? " ⚠" : ""}</td>)}</tr>
        </tbody>
      </table>
    </Esplodi>
  );
}
