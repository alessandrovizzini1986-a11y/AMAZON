import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { puoGiro } from "@/lib/portale-sync/server";
import { puoAprire } from "./navModel";
import { registroCompletezza } from "@/lib/completezza";
import { fraseMese, hrefBuco, nonLettiInParole, type IdDominio } from "@/domain/completezza";
import { etichettaMese } from "@/lib/mesi";

/**
 * Riquadro in testa a una pagina quando un mese non è completo: dato per dato cosa manca o è atteso (registro di completezza).
 * Così un mese a metà non si legge come un mese pieno. Niente riquadro se i mesi sono completi.
 */
export async function MeseIncompleto({ mesi, domini, cosa = "i numeri di questo mese" }: { mesi: string[]; domini: IdDominio[]; cosa?: string }) {
  const r = await registroCompletezza().catch(() => null);
  if (!r) return null;
  const righe = mesi.map((m) => ({ m, frasi: fraseMese(r.righe, m, domini) })).filter((x) => x.frasi.length);
  const nonLetti = nonLettiInParole(r.nonLetti, domini);
  if (!righe.length && !nonLetti) return null;
  // un collegamento solo verso le pagine che la persona apre davvero
  const user = await requireUser(), registro = puoAprire(user, "/caricamenti") && (await puoGiro(user));
  const apre = (href: string) => { const p = href.split(/[?#]/)[0]; return p === "/caricamenti" ? registro : puoAprire(user, p); };
  const rosso = righe.some((x) => x.frasi.some((f) => f.stato === "mancante"));
  return (
    <div className={`rounded-card border px-4 py-3 text-sm ${rosso ? "border-danger/40 bg-danger-soft" : "border-warn/40 bg-warn-soft"}`} role="note">
      {righe.map(({ m, frasi }) => (
        <p key={m} className="mb-1 last:mb-0">
          <b>{etichettaMese(m).replace(/^./, (c) => c.toUpperCase())} non è completo</b>, quindi {cosa} sono parziali o stimati:{" "}
          {frasi.map((f, i) => (
            <span key={f.dominio}>{i > 0 && " · "}{apre(hrefBuco(f.dominio, m)) ? <Link className={`underline ${f.stato === "mancante" ? "text-danger" : ""}`} href={hrefBuco(f.dominio, m)}>{f.testo}</Link> : <span className={f.stato === "mancante" ? "text-danger" : ""}>{f.testo}</span>}</span>
          ))}.
        </p>
      ))}
      {nonLetti && <p className="mb-1 last:mb-0"><b>Adesso non riesco a leggere: {nonLetti}.</b> Non so dire se per questi dati manca qualcosa: riprova tra qualche minuto.</p>}
      {registro && <p className="mt-1 text-xs text-ink-muted">Dettaglio, scadenze e chi deve dare ogni dato: <Link className="underline" href="/caricamenti?sezione=registro#registro">Cosa c&apos;è e cosa manca</Link>.</p>}
    </div>
  );
}
