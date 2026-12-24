"use client";
import { useEffect, useRef, useState } from "react";
import { codiceSegnalibro } from "@/lib/portale-sync/giro";

const NOMI = { giro: "FleetDSP – Giro portale", file: "FleetDSP – Recupero (file)" } as const;

/** Pagina HTML con il preferito, da tenere sul computer: si apre una volta e si trascina il pulsante nella barra dei preferiti. */
function paginaHtml(nome: string, codice: string, modo: "giro" | "file") {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const cosa = modo === "file"
    ? "Giro di recupero: legge dal portale Amazon tutti i dati che mancano al sito e alla fine scarica un file (recupero_portale_….json.gz). Il file non va caricato subito: prima si manda per il controllo, poi si carica in Rotte fatte."
    : "Giro di ogni giorno: legge dal portale Amazon i dati che mancano al sito e li salva da solo.";
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>${esc(nome)}</title><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:Arial,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;line-height:1.5">
<h1 style="font-size:22px">${esc(nome)}</h1><p>${esc(cosa)}</p>
<ol><li>Fai comparire la barra dei preferiti: Ctrl+Maiusc+B (su Mac Cmd+Maiusc+B).</li>
<li>Trascina il pulsante qui sotto nella barra dei preferiti.</li>
<li>Entra in logistics.amazon.it come sempre, poi premi il preferito sulla pagina del portale e tieni aperte le due finestre fino alla fine.</li></ol>
<p><a href="${esc(codice)}" style="display:inline-block;padding:10px 16px;background:#EB003F;color:#fff;border-radius:6px;font-weight:bold;text-decoration:none">★ ${esc(nome)}</a></p>
<p style="color:#666;font-size:13px">Il preferito fa solo letture sul portale con la tua sessione: password e codici restano nel tuo browser. Cliccato qui non fa nulla.</p></body></html>`;
}

/** Il preferito del giro (si trascina nella barra dei preferiti o si copia). L'indirizzo è un javascript:, che React non mette negli href:
 *  lo si imposta a mano dopo il caricamento, così si può trascinare. */
export function Segnalibro({ modo = "giro" }: { modo?: "giro" | "file" }) {
  const a = useRef<HTMLAnchorElement>(null);
  const [codice, setCodice] = useState("");
  const [msg, setMsg] = useState("");
  const nome = NOMI[modo];
  useEffect(() => { const c = codiceSegnalibro(window.location.origin, modo); setCodice(c); a.current?.setAttribute("href", c); }, [modo]);
  const scaricaHtml = () => {
    const blob = new Blob([paginaHtml(nome, codice, modo)], { type: "text/html" });
    const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = modo === "file" ? "preferito_recupero_portale.html" : "preferito_giro_portale.html";
    document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 30_000);
    setMsg("Pagina scaricata: aprila e trascina il pulsante nella barra dei preferiti.");
  };
  return (
    <span className="flex flex-wrap items-center gap-2">
      <a ref={a} className="btn-primary cursor-grab" onClick={(e) => { e.preventDefault(); alert("Trascina questo pulsante nella barra dei preferiti del browser. Poi, sulla pagina di logistics.amazon.it, premi il preferito."); }} title="Trascinami nella barra dei preferiti">★ {nome}</a>
      <button type="button" className="btn-secondary" disabled={!codice} onClick={async () => { try { await navigator.clipboard.writeText(codice); setMsg("Copiato: crea un nuovo preferito e incollalo come indirizzo (URL)."); } catch { setMsg("Il browser non mi lascia copiare: usa il trascinamento o la pagina HTML."); } }}>Copia il preferito</button>
      <button type="button" className="btn-secondary" disabled={!codice} onClick={scaricaHtml}>Scarica la pagina HTML del preferito</button>
      {msg && <span className="text-xs text-ok" role="status">{msg}</span>}
    </span>
  );
}
