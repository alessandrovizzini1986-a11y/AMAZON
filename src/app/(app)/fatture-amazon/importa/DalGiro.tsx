"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Guida } from "@/components/Guida";
import { tsv } from "@/domain/fatture/righe";
import { scarica } from "@/lib/presenze/excelUtil";
import { esportaDalGiro } from "./actions";

/** Fatture arrivate dal giro del portale Amazon e non ancora in fatt_2026: Scarica Excel o Copia righe, poi si segnano esportate. */
export function DalGiro({ fatture }: { fatture: { numero: string; ds: string; nRighe: number }[] }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [precompila, setPrecompila] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!fatture.length && !msg) return null;
  const numeri = fatture.map((f) => f.numero);
  const fai = async (come: "excel" | "copia") => {
    setLavoro(true); setMsg(null);
    try {
      const r = await esportaDalGiro({ numeri, precompila });
      if (come === "excel") {
        const { excelImport, nomeFileImport } = await import("@/lib/fatture/excelImport");
        await scarica(excelImport(r.righe, r.fatture, [], []), nomeFileImport());
        setMsg(`${r.fatture.length} fatture scaricate (${r.righe.length} righe): incollale in fondo a fatt_2026.`);
      } else {
        await navigator.clipboard.writeText(tsv(r.righe));
        setMsg(`${r.righe.length} righe copiate: incollale in fondo a fatt_2026 (prima colonna DS).`);
      }
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLavoro(false);
    }
  };
  return (
    <section className="card mb-6 p-4 text-sm md:p-5">
      <h2 className="mb-1 text-[19px] font-semibold">Arrivate dal giro del portale: {fatture.length} {fatture.length === 1 ? "fattura" : "fatture"} da incollare in fatt_2026<Guida
        cosa="Le fatture che il giro del portale Amazon ha scaricato e registrato nel sito, ma che non hai ancora incollato nel tuo file fatt_2026."
        da="Il giro del portale (Soldi → Amazon → Dati Amazon): scarica i PDF delle sole fatture nuove, li legge come questa pagina e ne salva le righe. Il PDF non si conserva."
        come="Stesse righe e stesse colonne dei PDF trascinati qui sotto. Con Scarica Excel o Copia righe le fatture diventano «esportate», come da Importa."
        perche="Fatturato, tariffe e rotte da contestare si aggiornano subito; fatt_2026 resta il tuo file e ci scrivi tu." /></h2>
      {fatture.length > 0 && <p className="mb-2 text-ink-muted">{fatture.map((f) => `${f.numero} (${f.ds}, ${f.nRighe} righe)`).join(" · ")}</p>}
      {fatture.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2"><input type="checkbox" checked={precompila} onChange={(e) => setPrecompila(e.target.checked)} /> MICRO/MACROAREA precompilate</label>
          <button type="button" className="btn-primary h-10" disabled={lavoro} onClick={() => fai("excel")}>Scarica Excel</button>
          <button type="button" className="btn-secondary h-10" disabled={lavoro} onClick={() => fai("copia")}>Copia righe</button>
        </div>
      )}
      {msg && <p className="mt-2 rounded-control bg-ok-soft px-3 py-2 text-ok" role="status">{msg}</p>}
    </section>
  );
}
