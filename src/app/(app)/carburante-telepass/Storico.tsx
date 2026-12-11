import { Guida } from "@/components/Guida";
import type { RunRiga } from "./dati";
import { MESI } from "@/domain/telepass/comune";

const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Storico elaborazioni con i totali per station. */
export function Storico({ runs, etichettaRighe }: { runs: RunRiga[]; etichettaRighe: string }) {
  // colonna Area C solo per il Telepass (le elaborazioni con le voci separate)
  const conVoci = runs.some((r) => r.voci);
  const areaC = (r: RunRiga) => (r.voci ? Object.values(r.voci).reduce((a, v) => a + v.areaC, 0) : null);
  return (
    <section className="card overflow-x-auto p-4 md:p-5">
      <h2 className="mb-3 text-[19px] font-semibold">Elaborazioni salvate<Guida cosa={"L'ultima elaborazione salvata di ognuno degli ultimi 24 mesi, dal mese più recente: numero di righe, totale, totali per station e anomalie."} da={"i file del mese elaborati e salvati da questa pagina"} come={"Se un mese è stato salvato più volte, qui e nel resto del sito vale l'ultima: le precedenti non si mostrano."} perche={"Sono i numeri che Rimborsi, il conto economico e i fogli dei costi prendono da qui. Per il Telepass la colonna Area C è la parte del totale che viene dagli accessi all'Area C di Milano (7,50 € l'uno)."} /></h2>
      {runs.length === 0 ? <p className="text-sm text-ink-muted">Nessuna elaborazione salvata.</p> : (
        <table className="table-base text-sm">
          <thead><tr><th>Mese</th><th>{etichettaRighe}</th><th>Totale €</th>{conVoci && <th>Area C €</th>}<th>Per station</th><th>Anomalie</th><th>File</th><th>Da</th><th>Il</th></tr></thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id}>
                <td className="font-semibold">{MESI[r.mese]} {r.anno}</td><td>{r.righe.toLocaleString("it-IT")}</td><td className="font-mono">{eur(r.totale)}</td>
                {conVoci && <td className="font-mono">{areaC(r) === null ? "—" : eur(areaC(r)!)}</td>}
                <td className="text-xs">{Object.entries(r.totali).map(([st, w]) => `${st} ${eur(Object.values(w).reduce((a, b) => a + b, 0))}`).join(" · ")}</td>
                <td className={r.anomalie ? "font-semibold text-warn" : "text-ok"}>{r.anomalie}</td>
                <td className="text-xs text-ink-muted">{r.nomeFile}</td><td>{r.eseguitoDa}</td><td>{new Date(r.eseguitoIl).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
