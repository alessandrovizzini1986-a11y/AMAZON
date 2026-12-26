import type * as Azioni from "@/app/(app)/portale-amazon/actions";
import { RPC_TELEFONO, type AzioneTelefono } from "@/lib/portale-sync/azioniTelefono";

/** Le azioni del sito che il giro chiama: dal computer sono le server action, dal telefono passano dall'indirizzo del riquadro. */
export type AzioniGiro = Pick<typeof Azioni, AzioneTelefono>;

/** Il collegamento con il sito non vale più (biglietto scaduto o tolto): il giro si ferma e lo dice. */
export class CollegamentoScaduto extends Error {
  constructor() { super("Il collegamento con il sito è scaduto. Premi «Chiudi», poi di nuovo il preferito e «Collega»: riparto da dove ero."); }
}

/**
 * Le stesse azioni, chiamate dal riquadro del telefono con il biglietto al posto del cookie. Il biglietto resta in
 * memoria in questa pagina: non va in un cookie, in un indirizzo o nella pagina di Amazon.
 */
export function azioniTelefono(biglietto: string): AzioniGiro {
  const chiama = (azione: AzioneTelefono) => async (...argomenti: unknown[]) => {
    const r = await fetch(RPC_TELEFONO, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${biglietto}` }, body: JSON.stringify({ azione, argomenti }) });
    if (r.status === 401) throw new CollegamentoScaduto();
    const x = (await r.json().catch(() => null)) as { ok?: boolean; risultato?: unknown; errore?: string } | null;
    if (!r.ok || !x?.ok) throw new Error(r.status < 500 && x?.errore ? x.errore : "Il sito ha risposto con un errore, quindi mi fermo. Quello già letto è salvato: premi di nuovo il preferito tra un po'.");
    return x.risultato;
  };
  return {
    pianoGiro: chiama("pianoGiro"), salvaLottoGiro: chiama("salvaLottoGiro"), chiudiGiro: chiama("chiudiGiro"), fattureDaPrendere: chiama("fattureDaPrendere"),
    registraFattureGiro: chiama("registraFattureGiro"), pianoHarmony: chiama("pianoHarmony"), importaHarmony: chiama("importaHarmony"), registraHarmonyGiro: chiama("registraHarmonyGiro"),
  } as AzioniGiro;
}
