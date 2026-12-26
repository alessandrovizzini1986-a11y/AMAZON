"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { esitoCollegamento, fraseCollegamento } from "@/domain/telematicaProva";
import { provaCollegamento } from "./actions";

type Fonte = "TARGA" | "FLOTTAWEB";
type Prova = { fonte: Fonte; chiamata: string; cosa: string; ok: boolean; stato: number | null; elementi: number | null; errore: string | null; eseguitaIl?: string };
const NOMI: Record<Fonte, string> = { TARGA: "Targa Telematics", FLOTTAWEB: "FlottaWeb" };
const quando = (iso?: string) => (iso ? new Date(iso).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "adesso");

/** il giorno della prova con l'anno: può essere vecchia di mesi. Senza data = appena fatta */
const il = (iso?: string) => (iso ? new Date(iso) : new Date()).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric" });
const COLORE = { SI: "text-ok", NO: "text-danger", NON_PROVATO: "text-ink-muted" } as const;

/** `superAdmin`: utente e password dei due portali GPS li vede e li cambia solo lui (Portali fornitori). */
export function TelematicaClient({ pronti, prove, superAdmin }: { pronti: Record<Fonte, boolean>; prove: Prova[]; superAdmin: boolean }) {
  const [righe, setRighe] = useState(prove);
  const [inCorso, setInCorso] = useState<Fonte | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [, parti] = useTransition();

  const prova = (f: Fonte) => {
    setInCorso(f); setErrore(null);
    parti(async () => {
      try { const esiti = await provaCollegamento(f); setRighe((r) => [...r.filter((x) => x.fonte !== f), ...esiti]); }
      catch { setErrore("La prova non è finita: riprova tra un minuto."); }
      finally { setInCorso(null); }
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {(Object.keys(NOMI) as Fonte[]).map((f) => {
        const mie = righe.filter((r) => r.fonte === f), e = esitoCollegamento(mie), diOggi = il(e.il) === il();
        return (
          <section key={f} className="card flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{NOMI[f]}<Guida cosa={`Se il sito riesce a entrare in ${NOMI[f]}, e quali dati riesce a leggere.`} da="Il portale stesso: il sito entra con l'utente e la password salvati in «Portali fornitori»." come="È l'ultima prova fatta. «Prova il collegamento» la rifà." perche="Se il sito non entra, i dati dei furgoni non arrivano." /></h2>
              {pronti[f] ? (
                <button className="btn-primary" disabled={inCorso !== null} onClick={() => prova(f)}>{inCorso === f ? "Sto provando…" : "Prova il collegamento"}</button>
              ) : superAdmin ? (
                <Link href="/portali" className="btn-secondary">Metti utente e password</Link>
              ) : null}
            </div>
            {pronti[f]
              ? <p className={`text-[17px] font-semibold leading-snug ${e.stato === "SI" && !diOggi ? "text-ink-muted" : COLORE[e.stato]}`}>{fraseCollegamento(e, il(e.il), diOggi)}{e.credenziali && superAdmin && <> <Link href="/portali" className="text-brand underline">Apri Portali fornitori</Link></>}</p>
              : <p className="text-[17px] font-semibold leading-snug text-danger">No, il sito non può entrare: mancano utente e password.</p>}
            {!pronti[f] && !superAdmin && <p className="text-sm text-slate-600">Li può mettere solo il titolare.</p>}
            {!pronti[f] && superAdmin && <p className="text-sm text-slate-600">In «Portali fornitori» aggiungi un portale chiamato <b>{NOMI[f]}</b> con il tuo utente e la tua password.</p>}
            {mie.length > 0 && (
              <Esplodi dentro titolo="Le letture provate, una per una" riassunto={e.nonRiuscite === null ? `${mie.length} righe` : `${e.letture} letture, ${e.nonRiuscite ? `${e.nonRiuscite} non riuscite` : "tutte riuscite"}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-slate-500"><th className="py-1 pr-3">Lettura</th><th className="py-1 pr-3">Com&apos;è andata</th><th className="py-1 pr-3">Righe lette</th><th className="py-1">Quando</th></tr></thead>
                  <tbody>
                    {mie.map((r) => (
                      <tr key={r.chiamata} className="border-t border-slate-100">
                        <td className="py-1.5 pr-3">{r.cosa}</td>
                        <td className={`py-1.5 pr-3 ${r.ok ? "text-emerald-700" : "text-red-700"}`}>{r.ok ? "Riuscita" : r.errore ?? "Non riuscita"}</td>
                        <td className="py-1.5 pr-3">{r.elementi ?? "—"}</td>
                        <td className="py-1.5 text-slate-500">{quando(r.eseguitaIl)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </Esplodi>
            )}
          </section>
        );
      })}
      {errore && <p className="text-sm text-red-700">{errore}</p>}
    </div>
  );
}
