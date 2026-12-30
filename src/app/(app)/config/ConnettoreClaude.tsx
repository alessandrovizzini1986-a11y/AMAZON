"use client";

import { useActionState, useState } from "react";
import { Guida } from "@/components/Guida";
import { generaCodiceConnettore, togliCodiceConnettoreAction, type StatoConnettore } from "./actions";

/** Configurazione → Connettore per Claude (solo super admin): genera o toglie il codice con cui Claude legge i numeri del sito. */
export function ConnettoreClaude({ indirizzo, dal }: { indirizzo: string; dal: string | null }) {
  const [nuovo, genera, generando] = useActionState<StatoConnettore, FormData>(generaCodiceConnettore, {});
  const [, togli, togliendo] = useActionState<StatoConnettore, FormData>(togliCodiceConnettoreAction, {});
  const [copiato, setCopiato] = useState("");
  const copia = (nome: string, testo: string) => navigator.clipboard.writeText(testo).then(() => setCopiato(nome)).catch(() => setCopiato(""));
  return (
    <section aria-labelledby="connettore" className="card mb-6 flex flex-col gap-3 p-4">
      <h2 id="connettore" className="font-semibold">Connettore per Claude<Guida
        cosa="L'accesso riservato con cui Claude, e il riquadro sul telefono, leggono i numeri del sito: furgoni per station, rotte fatte, rotte previste e spedizioni di GLS."
        da="Gli stessi numeri della Mappa dei furgoni, di Rotte fatte e di Com'è andata GLS. Solo conteggi: niente targhe, posizioni, persone o importi."
        come="Crei un codice e lo incolli in Claude, nella pagina dei connettori. Dopo non si può rileggere: se lo perdi ne crei un altro, e quello vecchio smette di valere."
        perche="Per avere questi numeri fuori dal sito senza renderli leggibili a tutti."
        fonte={[{ href: "/telematica/mappa", nome: "Mappa dei furgoni" }, { href: "/portale-amazon", nome: "Rotte fatte" }, { href: "/gls/controllo", nome: "Com'è andata GLS" }]}
      /></h2>
      <p className="text-sm text-ink-muted">{dal ? <>Codice attivo, creato il <b>{dal}</b>.</> : "Nessun codice attivo: per ora Claude non può leggere niente."}</p>
      {nuovo.codice && dal && (
        <div className="flex flex-col gap-2 rounded-control bg-ok-soft p-3 text-sm">
          <p className="font-semibold text-ok">Codice nuovo: copialo adesso, non si vedrà più.</p>
          <div className="flex flex-wrap items-center gap-2"><input readOnly aria-label="Codice" className="input min-w-0 flex-1 font-mono text-xs" value={nuovo.codice} onFocus={(e) => e.target.select()} autoComplete="off" />
            <button type="button" className="btn-secondary" onClick={() => copia("codice", nuovo.codice!)}>{copiato === "codice" ? "Copiato ✓" : "Copia il codice"}</button></div>
          <p>In Claude, dal browser: Connettori → Aggiungi → connettore personalizzato. Nome <b>FleetDSP</b>, l&apos;indirizzo qui sotto, metodo di accesso <b>API key</b>, inviata come <b>Authorization: Bearer</b>. Non incollarlo in una chat.</p>
        </div>
      )}
      {nuovo.errore && <p className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{nuovo.errore}</p>}
      <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-ink-muted">Indirizzo:</span><code className="break-all font-mono text-xs">{indirizzo}</code>
        <button type="button" className="btn-secondary" onClick={() => copia("indirizzo", indirizzo)}>{copiato === "indirizzo" ? "Copiato ✓" : "Copia l'indirizzo"}</button></div>
      <div className="flex flex-wrap gap-2">
        <form action={genera} onSubmit={(e) => { if (dal && !confirm("Il codice di adesso smette di valere subito. Lo faccio?")) e.preventDefault(); }}><button className="btn-primary" disabled={generando}>{generando ? "Creo il codice…" : dal ? "Crea un codice nuovo" : "Crea il codice"}</button></form>
        {dal && <form action={togli} onSubmit={(e) => { if (!confirm("Claude e il riquadro del telefono non leggeranno più niente dal sito. Lo faccio?")) e.preventDefault(); }}><button className="btn-secondary" disabled={togliendo}>{togliendo ? "Tolgo…" : "Togli l'accesso"}</button></form>}
      </div>
    </section>
  );
}
