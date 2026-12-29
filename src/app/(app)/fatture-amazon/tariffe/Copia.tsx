"use client";

import { useState } from "react";

/** Un testo pronto con «Copia»: resta in vista, così si può anche selezionare a mano. */
export function Copia({ titolo, testo }: { titolo: string; testo: string }) {
  const [esito, setEsito] = useState("");
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold text-brand">{titolo}</summary>
      <p className="mt-1 select-all whitespace-pre-line rounded-control bg-surface-sunken p-3 text-sm">{testo}</p>
      <button type="button" className="btn-secondary mt-2" onClick={() => navigator.clipboard.writeText(testo).then(() => setEsito("Copiato"), () => setEsito("Non riesco a copiare: seleziona il testo e copialo a mano"))}>Copia</button>
      {esito && <span className="ml-2" role="status">{esito}</span>}
    </details>
  );
}
