"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Guida } from "@/components/Guida";
import { tsv } from "@/domain/fatture/righe";
import { scarica } from "@/lib/presenze/excelUtil";
import { erroreSalvando } from "@/lib/erroreClient";
import { esportaDalGiro } from "./actions";

/** Fatture arrivate dal giro del portale Amazon e non ancora in fatt_2026: «Scarica in Excel» o «Copia le righe», poi si segnano esportate. */
export function DalGiro({ fatture }: { fatture: { numero: string; ds: string; nRighe: number }[] }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [precompila, setPrecompila] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  if (!fatture.length && !msg && !errore) return null;
  const numeri = fatture.map((f) => f.numero);
  const fai = async (come: "excel" | "copia") => {
    setLavoro(true); setMsg(null); setErrore(null);
    try {
      const r = await esportaDalGiro({ numeri, precompila });
      if (come === "excel") {
        const { excelImport, nomeFileImport } = await import("@/lib/fatture/excelImport");
        await scarica(excelImport(r.righe, r.fatture, [], []), nomeFileImport());
        setMsg(`Scaricate ✓ ${r.righe.length} righe: incollale in fondo a fatt_2026.`);
      } else {
        await navigator.clipboard.writeText(tsv(r.righe));
        setMsg(`Copiate ✓ ${r.righe.length} righe: incollale in fondo a fatt_2026, dalla colonna DS.`);
      }
      router.refresh();
    } catch (e) {
      setErrore(erroreSalvando(e));
    } finally {
      setLavoro(false);
    }
  };
  return (
    <section id="da-copiare" className="card mt-6 scroll-mt-28 p-4 text-sm md:p-5">
      <h2 className="mb-1 text-[19px] font-semibold">Già nel sito, da copiare nel tuo Excel: {fatture.length} {fatture.length === 1 ? "fattura" : "fatture"}<Guida
        cosa="Le fatture nuove che il giro del portale ha già messo nel sito e che non hai ancora copiato nel tuo Excel (foglio fatt_2026)."
        da="Il giro del portale, che scarica i PDF delle sole fatture nuove."
        come="Quando le scarichi o le copi spariscono da qui."
        perche="Se non tieni un tuo Excel non devi fare niente: nel sito ci sono già." /></h2>
      {fatture.length > 0 && <p className="mb-2 text-ink-muted">{fatture.map((f) => `${f.numero} (${f.ds}, ${f.nRighe} ${f.nRighe === 1 ? "riga" : "righe"})`).join(" · ")}</p>}
      {fatture.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2"><input type="checkbox" checked={precompila} onChange={(e) => setPrecompila(e.target.checked)} /> Riempi anche le colonne MICROAREA e MACROAREA</label>
          <button type="button" className="btn-primary h-10" disabled={lavoro} onClick={() => fai("excel")}>Scarica in Excel</button>
          <button type="button" className="btn-secondary h-10" disabled={lavoro} onClick={() => fai("copia")}>Copia le righe</button>
        </div>
      )}
      {msg && <p className="mt-2 rounded-control bg-ok-soft px-3 py-2 text-ok" role="status">{msg}</p>}
      {errore && <p className="mt-2 rounded-control bg-danger-soft px-3 py-2 text-danger" role="alert">{errore}</p>}
    </section>
  );
}
