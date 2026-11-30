"use client";

import Link from "next/link";
import type { RigaVista } from "@/lib/compliance/dati";
import { giorniA, it, MESI } from "@/domain/compliance/scadenze";
import { colorePortale, NOME_STATO, type ColorePortale } from "@/domain/compliance/stato";
import { nomeEntita } from "@/domain/compliance/mail";

// gli stessi colori del portale Compliance Tool
const FASCIA: Record<ColorePortale, string> = { ROSSO: "#ef9a9a", GIALLO: "#ffe082", VERDE: "#a5d6a7", VERDE_PIENO: "#22b033", GRIGIO: "#d5dbe3" };
const LEGENDA: [ColorePortale, string][] = [["ROSSO", "Non ancora caricato o respinto"], ["GIALLO", "Caricato, in validazione"], ["VERDE", "Validato"], ["VERDE_PIENO", "Caricato (folder senza validazione)"]];
const fatto = (r: RigaVista) => colorePortale(r.stato, r.workflow) !== "ROSSO";

/** L'anello di un mese: la parte blu è la quota di folder non più rossi, come sul portale. */
function Anello({ pct, sigla, grande, vuoto, onClick }: { pct: number; sigla: string; grande: boolean; vuoto: boolean; onClick?: () => void }) {
  const d = grande ? 96 : 64, sp = grande ? 11 : 8, r = (d - sp) / 2, c = 2 * Math.PI * r;
  return (
    <button type="button" onClick={onClick} disabled={vuoto} aria-label={`${sigla}: ${vuoto ? "nessuna riga" : `${pct}% fatto`}`} aria-pressed={grande} className="relative shrink-0 rounded-full disabled:opacity-40" style={{ width: d, height: d }}>
      <svg width={d} height={d} className="-rotate-90" aria-hidden>
        <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke="#cfd2d6" strokeWidth={sp} />
        {!vuoto && <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke="#3498db" strokeWidth={sp} strokeDasharray={`${(c * pct) / 100} ${c}`} />}
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center font-semibold text-[#8a8f96] ${grande ? "text-xl" : "text-sm"}`}>{sigla}</span>
    </button>
  );
}

/**
 * Il registro disegnato come il portale: un anello per mese e, sotto, i folder del mese con la fascia colorata.
 * Così quello che si vede qui si confronta a colpo d'occhio con quello che si vede sul portale.
 */
export function Portale({ righe, oggi, meseSel, setMeseSel, entita }: { righe: RigaVista[]; oggi: string; meseSel: string; setMeseSel: (m: string) => void; entita: "TUTTE" | "PS" | "ADECCO" }) {
  const anno = Number(meseSel.slice(0, 4)), mese = Number(meseSel.slice(5));
  const quali = (["PS", "ADECCO"] as const).filter((e) => entita === "TUTTE" || entita === e);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">{LEGENDA.map(([c, t]) => <span key={c} className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-6 rounded-sm" style={{ background: FASCIA[c] }} />{t}</span>)}</div>
      {quali.map((e) => {
        const sue = righe.filter((r) => r.entita === e && r.anno === anno && r.usato && r.stato !== "NON_APPLICABILE");
        const delMese = sue.filter((r) => r.mese === mese).sort((a, b) => (a.area === b.area ? a.ordine - b.ordine : a.area === "Giuslavoro" ? -1 : 1));
        return (
          <section key={e} className="card flex min-w-0 flex-col gap-3 overflow-hidden p-3 md:p-4">
            <h2 className="text-base font-semibold">Compliance Tool – {nomeEntita(e)} – {anno}</h2>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:gap-3">
              {MESI.map((n, i) => { const m = sue.filter((r) => r.mese === i + 1); return <Anello key={n} sigla={n.slice(0, 3).toUpperCase()} grande={i + 1 === mese} vuoto={m.length === 0} pct={m.length ? Math.round((m.filter(fatto).length / m.length) * 100) : 0} onClick={() => setMeseSel(`${anno}-${String(i + 1).padStart(2, "0")}`)} />; })}
            </div>
            {delMese.length === 0 ? <p className="text-sm text-ink-muted">Nel registro non ci sono righe di {MESI[mese - 1].toLowerCase()} per questa entità.</p> : (
              <ul className="grid gap-1.5 md:grid-cols-2">
                {delMese.map((r) => {
                  const col = colorePortale(r.stato, r.workflow), g = r.scadenzaPortale ? giorniA(r.scadenzaPortale, oggi) : null;
                  return (
                    <li key={r.id}>
                      <Link href={`/compliance/riga/${r.id}`} className="flex min-h-[48px] items-stretch overflow-hidden rounded-control border border-[#e3e6ea] bg-[#f4f5f7] shadow-sm hover:brightness-95">
                        <span className="w-10 shrink-0" style={{ background: FASCIA[col] }} aria-hidden />
                        <span className="flex min-w-0 flex-1 flex-col justify-center px-3 py-1 text-center">
                          <span className="truncate text-sm font-semibold text-[#5b6168]">{r.area === "Fiscale" ? "Fiscale · " : ""}{r.folder}{r.workflow ? "" : " – No workflow"}</span>
                          <span className="text-xs text-[#7b8087]">{NOME_STATO[r.stato]}{col === "ROSSO" && g !== null ? ` · ${g < 0 ? `scaduto il ${it(r.scadenzaPortale)}` : g === 0 ? "chiude oggi" : `${g} gg`}` : ""}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
