"use client";
import { useEffect } from "react";

/** Se l'indirizzo finisce con #id di un riquadro <details>, lo apre e ci porta sopra (es. /portale-amazon#recupero). */
export function ApriDaHash() {
  useEffect(() => {
    const apri = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const el = id ? document.getElementById(id) : null;
      if (el instanceof HTMLDetailsElement) { el.open = true; el.scrollIntoView({ block: "start" }); }
    };
    apri();
    window.addEventListener("hashchange", apri);
    return () => window.removeEventListener("hashchange", apri);
  }, []);
  return null;
}
