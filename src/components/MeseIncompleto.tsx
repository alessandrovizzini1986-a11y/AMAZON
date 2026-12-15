import Link from "next/link";
import { registroCompletezza } from "@/lib/completezza";
import { DOMINIO, fraseMese, type IdDominio } from "@/domain/completezza";
import { etichettaMese } from "@/lib/mesi";

/**
 * Riquadro in testa a una pagina quando un mese non è completo: dato per dato cosa manca o è atteso (registro di completezza).
 * Così un mese a metà non si legge come un mese pieno. Niente riquadro se i mesi sono completi.
 */
export async function MeseIncompleto({ mesi, domini, cosa = "i numeri di questo mese" }: { mesi: string[]; domini: IdDominio[]; cosa?: string }) {
  const r = await registroCompletezza().catch(() => null);
  if (!r) return null;
  const righe = mesi.map((m) => ({ m, frasi: fraseMese(r.righe, m, domini) })).filter((x) => x.frasi.length);
  if (!righe.length) return null;
  const rosso = righe.some((x) => x.frasi.some((f) => f.stato === "mancante"));
  return (
    <div className={`rounded-card border px-4 py-3 text-sm ${rosso ? "border-danger/40 bg-danger-soft" : "border-warn/40 bg-warn-soft"}`} role="note">
      {righe.map(({ m, frasi }) => (
        <p key={m} className="mb-1 last:mb-0">
          <b>{etichettaMese(m).replace(/^./, (c) => c.toUpperCase())} non è completo</b>, quindi {cosa} sono parziali o stimati:{" "}
          {frasi.map((f, i) => (
            <span key={f.dominio}>{i > 0 && " · "}<Link className={`underline ${f.stato === "mancante" ? "text-danger" : ""}`} href={DOMINIO[f.dominio].href}>{f.testo}</Link></span>
          ))}.
        </p>
      ))}
      <p className="mt-1 text-xs text-ink-muted">Dettaglio, scadenze e chi deve dare ogni dato nel <Link className="underline" href="/caricamenti?sezione=registro#registro">registro di completezza</Link>.</p>
    </div>
  );
}
