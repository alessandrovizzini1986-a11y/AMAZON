"use client";

import { useState } from "react";
import type { Livello } from "@/domain/gls/chiInZona";
import { LIVELLO_SCRITTO } from "./sintesi";

/** La griglia autista × zona, una lettera alla volta: tutte insieme sono una sessantina di colonne. Il colore è sempre accompagnato dal numero. */
const COLORE: Record<Livello, string> = { conosce: "bg-ok-soft font-bold text-ok", sa: "bg-brand-light font-semibold text-brand", provato: "text-ink-muted", mai: "" };
export type RigaGriglia = { nome: string; celle: Record<string, { n: number; livello: Livello }> };
export function Griglia({ zone, righe }: { zone: { codice: string; nome: string | null }[]; righe: RigaGriglia[] }) {
  const lettere = [...new Set(zone.map((z) => z.codice[0]))], [l, setL] = useState(lettere[0] ?? "");
  const col = zone.filter((z) => z.codice[0] === l), somma = (r: RigaGriglia) => col.reduce((s, z) => s + (r.celle[z.codice]?.n ?? 0), 0), dentro = righe.filter((r) => somma(r) > 0).sort((a, b) => somma(b) - somma(a) || a.nome.localeCompare(b.nome, "it"));
  return (
    <>
      <div role="group" aria-label="Zone che cominciano per" className="flex flex-wrap gap-2">{lettere.map((x) => <button key={x} type="button" aria-pressed={x === l} onClick={() => setL(x)} className={`inline-flex min-h-[40px] min-w-[44px] items-center justify-center rounded-full border px-4 text-[14px] font-semibold ${x === l ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised"}`}>{x}</button>)}</div>
      <p className="mt-2 flex flex-wrap gap-2 text-[13px]">{(["conosce", "sa", "provato"] as const).map((k) => <span key={k} className={`rounded px-2 py-0.5 ${COLORE[k]}`}>{k === "conosce" ? "15 o più" : k === "sa" ? "da 5 a 14" : "da 1 a 4"}: {LIVELLO_SCRITTO[k]}</span>)}</p>
      <div className="mt-2 overflow-x-auto"><table data-tabella="larga" data-tabella-intera data-senza-striscia className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2">
        <thead><tr><th>Autista</th>{col.map((z) => <th key={z.codice} title={z.nome ?? undefined} className="text-center">{z.codice}</th>)}</tr></thead>
        <tbody>{dentro.map((r) => <tr key={r.nome}><td className="whitespace-nowrap font-semibold">{r.nome}</td>{col.map((z) => { const c = r.celle[z.codice]; return <td key={z.codice} className={`text-center tabular-nums ${c ? COLORE[c.livello] : ""}`}>{c?.n ?? ""}</td>; })}</tr>)}</tbody>
        <tfoot><tr className="font-semibold"><td>Totale, ci sanno andare</td>{col.map((z) => <td key={z.codice} className="text-center tabular-nums">{dentro.filter((r) => (r.celle[z.codice]?.n ?? 0) >= 5).length}</td>)}</tr></tfoot>
      </table></div>
    </>
  );
}
