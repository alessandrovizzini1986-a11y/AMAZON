"use client";

import { useEffect, useState } from "react";
import { COOKIE_TOLTO } from "@/domain/accesso";
import { Neve } from "./Neve";
import { Meteo } from "./Meteo";
import { Cielo } from "./Cielo";
import { Addobbi } from "@/components/natale/Addobbi";

export default function LoginPage() {
  const [errore, setErrore] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // chi era dentro e non ha più l'accesso arriva qui (vedi ./uscita/route.ts): senza una riga sembrerebbe un guasto
  const [tolto, setTolto] = useState(false);
  useEffect(() => { setTolto(document.cookie.split("; ").includes(`${COOKIE_TOLTO}=1`)); }, []);

  /**
   * L'accesso va a un indirizzo fisso (./accedi/route.ts), non a una server action: così funziona anche se questa pagina
   * è rimasta aperta da prima di una pubblicazione del sito. Dopo, il sito si apre da capo (versione nuova).
   */
  async function accedi(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (pending) return;
    const dati = new FormData(ev.currentTarget);
    setPending(true); setErrore(null);
    try {
      const r = await fetch("/login/accedi", {
        method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ email: String(dati.get("email") ?? ""), password: String(dati.get("password") ?? "") }),
      });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; errore?: string } | null;
      if (r.ok && j?.ok) {
        // chi è arrivato qui dalla finestra del giro torna al giro (valori fissi, vedi il middleware)
        const dopo = new URLSearchParams(window.location.search).get("dopo");
        window.location.assign(dopo === "giro-app" ? "/giro-portale?app=1" : dopo === "giro" ? "/giro-portale" : dopo === "giro-q8-app" ? "/giro-q8?app=1" : dopo === "giro-q8" ? "/giro-q8" : dopo === "giro-gls-app" ? "/giro-bettermile?app=1" : dopo === "giro-gls" ? "/giro-bettermile" : "/");
        return;
      }
      setErrore(j?.errore ?? "L'accesso non è riuscito: ricarica la pagina e riprova.");
    } catch {
      setErrore("Non riesco a collegarmi al sito: controlla la connessione e riprova.");
    }
    setPending(false);
  }

  return (
    <main className="auth-backdrop flex min-h-screen items-center justify-center p-4">
      <Addobbi soloLogo />
      <div className="w-full max-w-sm">
        {/* data-neve: la neve di dicembre si posa qui (./neve/motore.ts) */}
        <div className="card relative z-10 w-full p-8 shadow-lift" data-neve>
          <div className="mb-8 text-center">
            {/* logo generato dal Brand Kit Canva (design DAHOu9CU_-c) */}
            <div className="relative mx-auto -my-4 h-32 w-32" data-logo-natale="grande">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logo.png" alt="FleetDSP" className="h-32 w-32 object-contain" />
            </div>
            <p className="mt-1 text-sm text-ink-muted">Il gestionale dei furgoni</p>
          </div>
          {tolto && !errore && <p role="status" className="mb-4 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Il tuo accesso al sito è stato tolto. Se non te l&apos;aspettavi, chiedi a chi te l&apos;aveva dato.</p>}
          <form onSubmit={accedi} className="space-y-4">
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input className="input" id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <input
                  className="input pr-12"
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 px-3 text-sm text-ink-muted hover:text-ink"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Nascondi password" : "Mostra password"}
                  tabIndex={-1}
                >
                  {showPassword ? "🙈" : "👁️"}
                </button>
              </div>
            </div>
            {errore && (
              <p className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{errore}</p>
            )}
            <button className="btn-primary w-full" disabled={pending}>
              {pending ? "Entro…" : "Accedi"}
            </button>
          </form>
        </div>
        <p className="relative z-10 mt-6 text-center text-xs text-slate-400">
          Non ricordi la password? Chiedine una nuova a chi ti ha dato l&apos;accesso.
        </p>
      </div>
      {/* neve di dicembre e, per chi lo trova, il mini gioco (doppio clic sul pupazzo) */}
      <Neve />
      {/* il cielo vero (alba, giorno, tramonto, notte, luna, eclissi): tutto l'anno */}
      <Cielo />
      {/* fuori dalle feste: il meteo vero del posto e il furgoncino (docs/ux-guida/PROMPT_meteo_login.md) */}
      <Meteo />
    </main>
  );
}
