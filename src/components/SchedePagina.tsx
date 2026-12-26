"use client";

import { useEffect, useLayoutEffect, useState } from "react";

/**
 * Schede dentro una pagina lunga: mostra solo le parti con data-scheda="<id>" della scheda scelta.
 * La scheda si sceglie con ?sezione=<id> o con un link #<id> (anche di un elemento dentro la scheda); senza
 * JavaScript si vede tutto. Il cambio aggiorna l'indirizzo, così il link si può copiare.
 * Mentre la pagina si carica non si vedono le altre schede (con i loro numeri, anche gli 0, che poi sparivano): un piccolo
 * script, prima che il contenuto arrivi, nasconde le schede non scelte con una regola di stile, che poi segue la scheda scelta.
 */
const ID_STILE = "schede-iniziali";
/** Script che gira mentre la pagina arriva: sceglie la scheda come fa il componente (?sezione=, #scheda, la prima). */
const scriptIniziale = (ids: string[]) => `(function(){try{var ids=${JSON.stringify(ids)};var q=new URLSearchParams(location.search).get("sezione");var h=location.hash.slice(1);
if(h&&ids.indexOf(h)<0)return;var a=ids.indexOf(h)>=0?h:(q&&ids.indexOf(q)>=0?q:ids[0]);if(document.getElementById("${ID_STILE}"))return;
var st=document.createElement("style");st.id="${ID_STILE}";st.textContent='[data-scheda]:not([data-scheda="'+a+'"]){display:none!important}';document.head.appendChild(st);}catch(e){}})();`;
export function SchedePagina({ schede, etichetta = "Parti della pagina" }: { schede: { id: string; label: string }[]; etichetta?: string }) {
  const [attiva, setAttiva] = useState<string | null>(null);
  useEffect(() => {
    const scegli = () => {
      const q = new URLSearchParams(window.location.search).get("sezione");
      const h = window.location.hash.slice(1);
      const daHash = h ? (document.getElementById(h)?.closest("[data-scheda]") as HTMLElement | null)?.dataset.scheda ?? (schede.some((s) => s.id === h) ? h : null) : null;
      setAttiva(daHash ?? (q && schede.some((s) => s.id === q) ? q : schede[0].id));
    };
    scegli();
    window.addEventListener("hashchange", scegli);
    return () => window.removeEventListener("hashchange", scegli);
  }, [schede]);
  // prima del disegno, così anche aprendo la pagina dal menu non si vedono per un attimo le altre schede
  // la regola resta anche dopo: le parti che arrivano più tardi (caricate a pezzi) si nascondono da sole
  useLayoutEffect(() => {
    const a = attiva ?? (document.getElementById(ID_STILE) ? null : schede[0].id);
    if (!a) return;
    let st = document.getElementById(ID_STILE);
    if (!st) { st = document.createElement("style"); st.id = ID_STILE; document.head.appendChild(st); }
    st.textContent = `[data-scheda]:not([data-scheda="${a}"]){display:none!important}`;
    document.querySelectorAll<HTMLElement>("[data-scheda]").forEach((el) => { el.hidden = el.dataset.scheda !== a; });
  }, [attiva, schede]);
  // uscendo dalla pagina la regola va tolta: un'altra pagina può avere schede con gli stessi nomi
  useEffect(() => () => { document.getElementById(ID_STILE)?.remove(); }, []);
  useEffect(() => {
    if (!attiva) return;
    const h = window.location.hash.slice(1);
    if (h) document.getElementById(h)?.scrollIntoView({ block: "start" });
  }, [attiva]);
  const vai = (id: string) => {
    setAttiva(id);
    const u = new URL(window.location.href);
    u.searchParams.set("sezione", id); u.hash = "";
    window.history.replaceState(null, "", u.toString());
  };
  return (
    <>
    <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: scriptIniziale(schede.map((x) => x.id)) }} />
    <nav aria-label={etichetta} className="sticky top-14 z-10 -mx-4 flex gap-2 overflow-x-auto bg-surface/95 px-4 py-2 backdrop-blur md:top-[68px] md:mx-0 md:px-0 print:hidden">
      {schede.map((s) => (
        <button key={s.id} type="button" onClick={() => vai(s.id)} aria-current={attiva === s.id ? "true" : undefined}
          className={`min-h-[40px] shrink-0 rounded-full border px-4 text-sm font-medium transition-colors ${attiva === s.id ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised text-ink hover:border-brand"}`}>
          {s.label}
        </button>
      ))}
    </nav>
    </>
  );
}
