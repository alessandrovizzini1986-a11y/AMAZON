"use client";
import { useEffect, useRef, useState } from "react";
import { Guida } from "@/components/Guida";
import { codiceSegnalibroQ8, NOME_PREFERITO_Q8 } from "@/domain/q8/giro";

/** Il preferito che scarica da Q8 i rifornimenti e l'elenco delle carte. L'indirizzo è un javascript:, che React non mette negli href: si imposta dopo il caricamento. */
export function PreferitoQ8({ ultimo }: { /** ultimo giorno con rifornimenti nel sito, gg/mm */ ultimo: string | null }) {
  const a = useRef<HTMLAnchorElement>(null);
  const [codice, setCodice] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { const c = codiceSegnalibroQ8(window.location.origin); setCodice(c); a.current?.setAttribute("href", c); }, []);
  return (
    <section id="ogni-giorno" className="card scroll-mt-28 p-4 md:p-5">
      <h2 className="mb-1 text-[19px] font-semibold">Ogni giorno: prendi i rifornimenti da Q8 con un tocco
        <Guida cosa={"Un preferito del browser che legge dal portale delle carte Q8 i rifornimenti del mese e l'elenco delle carte, e li salva nel sito."} da={"il portale delle carte Q8, con il tuo accesso"} come={"Scarica lo stesso file Excel che scaricheresti a mano, dal 1° del mese a oggi, e lo salva come il file trascinato qui sotto. Se il file non è quello chiesto non salva niente."} perche={"Così le tessere usate in modo strano si vedono il giorno dopo, non a fine mese."} />
      </h2>
      <p className="mb-3 text-sm text-ink-muted">{ultimo ? `Nel sito i rifornimenti arrivano al ${ultimo}. ` : ""}Trascina il pulsante nella barra dei preferiti, una volta sola. Poi ogni giorno: entra nel portale delle carte Q8 e premilo lì.</p>
      <span className="flex flex-wrap items-center gap-2">
        <a ref={a} className="btn-primary cursor-grab" onClick={(e) => { e.preventDefault(); setMsg("Non si preme qui: trascinalo nella barra dei preferiti. Poi premilo sulla pagina del portale delle carte Q8."); }} title="Trascinami nella barra dei preferiti">★ {NOME_PREFERITO_Q8}</a>
        <button type="button" className="btn-secondary" disabled={!codice} onClick={async () => { try { await navigator.clipboard.writeText(codice); setMsg("Copiato ✓ Crea un preferito nuovo e incollalo al posto dell'indirizzo."); } catch { setMsg("Il browser non mi lascia copiare: trascina il pulsante."); } }}>Copia il preferito</button>
        {msg && <span className="text-xs text-ok" role="status">{msg}</span>}
      </span>
      <p className="mt-3 text-xs text-ink-muted">Legge e basta: password e codici restano nel tuo browser. Aggiorna anche le carte nuove e quelle bloccate.</p>
    </section>
  );
}
