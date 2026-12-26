"use client";

import { useState } from "react";
import { Guida } from "@/components/Guida";
import type { RigaVista } from "@/lib/compliance/dati";
import { daChiedereOra, linkTeams, messaggioRapido, nomeEntita } from "@/domain/compliance/mail";
import { mia } from "@/domain/compliance/stato";
import { segnaRichiesti } from "./actions";

/**
 * Messaggi corti da mandare su Teams ai referenti: cosa manca e quanto tempo resta. Uno per referente ed entità,
 * sempre aggiornati dal registro. Le righe che toccano a chi guarda (es. Elenco del Personale) sono elencate a parte.
 */
export function MessaggiRapidi({ righe, oggi, io, attesa, fai }: { righe: RigaVista[]; oggi: string; io: { nome: string; cognome: string }; attesa: boolean; fai: (f: () => Promise<unknown>) => void }) {
  const [copiato, setCopiato] = useState<string | null>(null);
  const ora = daChiedereOra(righe, oggi);
  const mie = ora.filter((r) => mia(r.owner, io)), altrui = ora.filter((r) => !mia(r.owner, io));
  const gruppi = [...altrui.reduce((m, r) => { const k = `${r.owner}|${r.entita}`; m.set(k, [...(m.get(k) ?? []), r]); return m; }, new Map<string, RigaVista[]>()).values()].sort((a, b) => a[0].entita.localeCompare(b[0].entita) || a[0].owner.localeCompare(b[0].owner));
  const copia = async (k: string, testo: string) => { try { await navigator.clipboard.writeText(testo); setCopiato(k); window.setTimeout(() => setCopiato(null), 3000); } catch { setCopiato(null); } };

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-[17px] font-semibold">Messaggi per Teams: {gruppi.length}<Guida cosa="Un messaggio corto per ogni persona e azienda: cosa manca e quanto tempo resta." da="Quello che si segna in questo registro." come="Ci sono i documenti respinti e quelli non ancora caricati, già scaduti o che il portale chiude entro 3 settimane. Quelli che toccano a te sono in fondo." perche="Per sollecitare senza scrivere niente." /></h2>
      <p className="text-sm text-ink-muted">Copia il messaggio e incollalo su Teams.</p>
      {gruppi.length === 0 && <p className="card bg-ok-soft p-4 text-sm text-ok">✓ Adesso non c&apos;è niente da chiedere.</p>}
      <div className="grid gap-2 md:grid-cols-2">
        {gruppi.map((g) => {
          const k = `${g[0].owner}|${g[0].entita}`, testo = messaggioRapido({ owner: g[0].owner, entita: g[0].entita, righe: g, oggi }), email = [...new Set(g.map((r) => r.ownerEmail).filter(Boolean))].join(","), daSegnare = g.filter((r) => r.stato === "DA_RICHIEDERE");
          return (
            <section key={k} className="card flex flex-col gap-2 p-3 md:p-4">
              <h3 className="font-semibold">{g[0].owner} <span className="font-normal text-ink-muted">· {nomeEntita(g[0].entita)}</span></h3>
              <pre className="whitespace-pre-wrap rounded-control bg-surface-raised p-3 font-sans text-sm">{testo}</pre>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn-primary" onClick={() => copia(k, testo)}>{copiato === k ? "Copiato ✓" : "Copia il messaggio"}</button>
                {email ? <a className="btn-secondary" href={linkTeams(email, testo)} target="_blank" rel="noreferrer">Apri in Teams</a> : <span className="text-xs text-ink-muted">Per aprire Teams da qui manca la sua email: mettila in «Gestione del registro».</span>}
                {daSegnare.length > 0 && <button type="button" className="btn-secondary" disabled={attesa} onClick={() => fai(() => segnaRichiesti(daSegnare.map((r) => r.id)))}>L&apos;ho mandato: segna richiesti</button>}
              </div>
            </section>
          );
        })}
      </div>
      {mie.length > 0 && <p className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800"><b>Toccano a te:</b> {mie.map((r) => `${r.folder} (${r.entita}, ${String(r.mese).padStart(2, "0")}/${r.anno})`).join("; ")}</p>}
    </div>
  );
}
