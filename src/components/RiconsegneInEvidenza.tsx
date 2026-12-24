import Link from "next/link";
import { fraseRiconsegne } from "@/domain/flotta/riconsegne";
import { riconsegneAperte } from "@/lib/flotta/riconsegne";

/**
 * I furgoni da riconsegnare, in evidenza dove si guarda ogni mattina (titolare 21/12/2026: «la pagina della restituzione non la
 * vedo»). Una riga sola, che porta alla pagina Mezzi → Furgoni da restituire; niente da restituire = niente riga. La mostra chi può
 * aprire quella pagina: lo decide chi la mette (`vehicle.manage`).
 */
export async function RiconsegneInEvidenza({ station = null, riquadro = false }: { station?: string | null; riquadro?: boolean }) {
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const b = await riconsegneAperte(oggi, station).catch(() => null);
  const frase = b ? fraseRiconsegne(b) : null;
  if (!b || !frase) return null;
  const urgente = b.oggi > 0 || b.arretrati > 0;
  const dentro = (
    <>
      <b>Furgoni da restituire{station ? ` a ${station}` : ""}.</b> {frase}{" "}
      <Link className="whitespace-nowrap font-semibold underline" href="/vehicles/riconsegne" id="apri-riconsegne">Apri i furgoni da restituire</Link>
    </>
  );
  return riquadro
    ? <p className={`rounded-card border px-4 py-3 text-sm ${urgente ? "border-warn/50 bg-warn-soft" : "border-line bg-surface-2"}`} role="status" id="riconsegne-evidenza">{dentro}</p>
    : <p className="mt-2 text-sm" id="riconsegne-evidenza">{dentro}</p>;
}
