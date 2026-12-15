import { Guida } from "@/components/Guida";
import { confronta, fraseConfronto, SOGLIA_CONFRONTO, type RigaConfronto } from "@/domain/confrontoPrima";

const n = (x: number | null, dec: number) => (x === null ? "—" : x.toLocaleString("it-IT", { maximumFractionDigits: dec, minimumFractionDigits: dec }));
const ETICHETTA = { nuova: "nuova", sparita: "sparita", oltre: "da guardare", ok: "" } as const;

/**
 * Tabella «prima e adesso» di un file da caricare, con le voci che si spostano più della soglia evidenziate.
 * Si mostra nell'anteprima, prima del pulsante che salva: il confronto non blocca niente, aiuta a vedere un file sbagliato.
 */
export function ConfrontoPrima({ titolo, prima, adesso, righe, unita = "", decimali = 0, soglia = SOGLIA_CONFRONTO, nota }: {
  titolo: string; prima: string; adesso: string; righe: RigaConfronto[]; unita?: string; decimali?: number; soglia?: number; nota?: string;
}) {
  const es = confronta(righe, soglia);
  const tot = (k: "prima" | "adesso") => es.reduce((a, e) => a + (e[k] ?? 0), 0);
  const [totale] = confronta([{ voce: "Totale", prima: tot("prima") || null, adesso: tot("adesso") || null }], soglia);
  return (
    <div className="rounded-control border border-line p-3">
      <p className="text-sm font-semibold">{titolo}<Guida cosa={`Per ogni voce il valore di ${prima} e quello del file che stai caricando, con la differenza.`} da={`Il caricamento salvato prima (${prima}) e il file che hai appena trascinato, non ancora salvato.`} come={`Differenza = adesso − prima; in % sul valore di prima. Si evidenziano le voci che cambiano più del ${Math.round(soglia * 100)}% (soglia confermata dal titolare), quelle nuove e quelle sparite.`} perche="Per accorgersi prima di salvare di un file sbagliato, di un mese scambiato o di una station mancante." /></p>
      <p className={`mt-1 text-sm ${es.some((e) => e.segnale !== "ok") ? "text-warn" : "text-ok"}`}>{fraseConfronto(es, prima, soglia)}</p>
      {nota && <p className="mt-1 text-xs text-ink-muted">{nota}</p>}
      <div className="mt-2 overflow-x-auto">
        <table className="table-base text-sm">
          <thead><tr><th>Voce</th><th className="text-right">{prima}</th><th className="text-right">{adesso}</th><th className="text-right">Differenza</th><th className="text-right">%</th><th></th></tr></thead>
          <tbody>
            {[...es, ...(es.length > 1 ? [totale] : [])].map((e) => (
              <tr key={e.voce} className={e.voce === "Totale" ? "font-semibold" : e.segnale !== "ok" ? "bg-warn-soft" : ""}>
                <td>{e.voce}</td>
                <td className="text-right font-mono">{n(e.prima, decimali)}{e.prima !== null && unita ? ` ${unita}` : ""}</td>
                <td className="text-right font-mono">{n(e.adesso, decimali)}{e.adesso !== null && unita ? ` ${unita}` : ""}</td>
                <td className="text-right font-mono">{e.delta === null ? "—" : `${e.delta > 0 ? "+" : ""}${n(e.delta, decimali)}`}</td>
                <td className="text-right font-mono">{e.pct === null ? "—" : `${e.pct > 0 ? "+" : ""}${Math.round(e.pct * 100)}%`}</td>
                <td className="text-xs text-warn">{ETICHETTA[e.segnale]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
