import { registroCompletezza } from "@/lib/completezza";
import { fraseMese, nonLettiInParole, rigaAvvisi, type IdDominio } from "@/domain/completezza";
import { etichettaMese } from "@/lib/mesi";
import { MeseIncompleto } from "@/components/MeseIncompleto";

/**
 * Gli avvisi di un mese in una riga sola, da mettere sotto i numeri: colorata, dice subito cosa manca e si apre su tutto il
 * resto (`MeseIncompleto` intero e quello che la pagina mette in `children`). `altro` = cosa aggiungere nella riga chiusa.
 */
export async function AvvisiMese({ mese, domini, cosa, altro = [], children }: { mese: string; domini: IdDominio[]; cosa: string; altro?: string[]; children?: React.ReactNode }) {
  const r = await registroCompletezza().catch(() => null);
  const nonLetti = r && nonLettiInParole(r.nonLetti, domini);
  const riga = rigaAvvisi(etichettaMese(mese), r && fraseMese(r.righe, mese, domini), nonLetti ? [...altro, `adesso non riesco a leggere ${nonLetti}`] : altro);
  if (!riga) return null;
  return (
    <details className={`rounded-card border px-4 py-3 text-sm ${riga.rosso ? "border-danger/40 bg-danger-soft" : "border-warn/40 bg-warn-soft"}`}>
      <summary className="cursor-pointer font-semibold">{riga.testo} <span className="font-normal text-ink-muted">Apri per il dettaglio.</span></summary>
      <div className="mt-3 flex flex-col gap-3">
        <MeseIncompleto mesi={[mese]} domini={domini} cosa={cosa} />
        {children}
      </div>
    </details>
  );
}
