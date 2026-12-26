"use client";

import { useRef, useState, useTransition } from "react";
import { previewImportAction, commitImportAction, type PreviewResult, type CommitResult } from "./actions";
import { Aiuto } from "@/components/Aiuto";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";

type SpecField = { key: string; label: string; required: boolean };
type SpecInfo = { entity: string; label: string; description: string; fields: SpecField[] };

export function ImportWizard({ specs }: { specs: SpecInfo[] }) {
  const [entity, setEntity] = useState<string>(specs[0].entity);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, number | null>>({});
  const [mode, setMode] = useState<"partial" | "strict">("partial");
  const [result, setResult] = useState<CommitResult | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const spec = specs.find((s) => s.entity === entity)!;
  const daSalvare = !!preview && !preview.error && preview.validCount > 0;
  const daConfermare = useDaConfermare<HTMLDivElement>(daSalvare);

  function buildFormData(withMapping: boolean) {
    const file = fileRef.current?.files?.[0];
    if (!file) return null;
    const fd = new FormData();
    fd.set("entity", entity);
    fd.set("file", file);
    if (withMapping) fd.set("mapping", JSON.stringify(mapping));
    fd.set("mode", mode);
    return fd;
  }

  function analyze(useCurrentMapping = false) {
    const fd = buildFormData(useCurrentMapping);
    if (!fd) return;
    setResult(null);
    startTransition(async () => {
      const p = await previewImportAction(fd);
      setPreview(p);
      setMapping(p.mapping);
    });
  }

  function commit() {
    const fd = buildFormData(true);
    if (!fd) return;
    startTransition(async () => {
      const r = await commitImportAction(fd);
      setResult(r);
      if (r.ok) setPreview(null);
    });
  }

  return (
    <div className="space-y-6">
      {/* 1. cosa caricare e modello Excel */}
      <section className="card p-5">
        <h2 className="font-semibold mb-3">1 · Scegli cosa caricare</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {specs.map((s) => (
            <button
              key={s.entity}
              onClick={() => { setEntity(s.entity); setPreview(null); setResult(null); }}
              className={`text-left rounded-control border px-3 py-2.5 text-sm transition-colors ${
                s.entity === entity ? "border-brand bg-brand-light font-semibold" : "border-line hover:bg-surface-sunken"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-ink-muted mt-3">{spec.description}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 text-sm">
          <a className="inline-flex min-h-[44px] items-center underline text-brand" href={`/api/import/template/${entity}`}>Scarica il modello (Excel)</a>
          <a className="inline-flex min-h-[44px] items-center underline text-brand" href={`/api/import/template/${entity}?format=csv`}>Scarica il modello (CSV)</a>
        </div>
      </section>

      {/* 2. upload e anteprima */}
      <section className="card p-5">
        <h2 className="font-semibold mb-3">2 · Carica il file e guarda l&apos;anteprima</h2>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv"
            className="text-sm"
            onChange={() => { setPreview(null); setResult(null); }}
          />
          <button className="btn-primary" onClick={() => analyze(false)} disabled={pending}>
            {pending ? "Leggo il file…" : "Leggi il file"}
          </button> <Aiuto k="import.analizza" />
        </div>

        {preview?.error && (
          <p className="mt-4 text-sm text-danger bg-danger-soft rounded-control px-3 py-2">{preview.error}</p>
        )}

        {preview && !preview.error && (
          <div ref={daConfermare} tabIndex={-1} className="mt-5 scroll-mt-24 space-y-5 outline-none">
            {daSalvare && <NonAncoraSalvato bottone="Salva le righe" />}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-control bg-ok-soft py-3">
                <div className="text-2xl font-bold text-ok">{preview.validCount}</div>
                <div className="text-xs text-ink-muted">righe che vanno bene</div>
              </div>
              <div className="rounded-control bg-warn-soft py-3">
                <div className="text-2xl font-bold text-warn">{preview.duplicateCount}</div>
                <div className="text-xs text-ink-muted">righe che ci sono già</div>
              </div>
              <div className="rounded-control bg-danger-soft py-3">
                <div className="text-2xl font-bold text-danger">{preview.errorCount}</div>
                <div className="text-xs text-ink-muted">righe da correggere</div>
              </div>
            </div>

            {/* mapping colonne flessibile */}
            <details className="rounded-control border border-line p-3" open={Object.values(mapping).some((v) => v === null)}>
              <summary className="text-sm font-semibold cursor-pointer">
                Quale colonna è cosa {Object.values(mapping).some((v) => v === null) && (
                  <span className="text-warn">— alcune colonne non le riconosco: indicale tu qui sotto</span>
                )}
              </summary>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {spec.fields.map((f) => (
                  <label key={f.key} className="flex items-center gap-2 text-sm">
                    <span className="w-44 shrink-0 truncate">
                      {f.label}{f.required && <span className="text-danger">*</span>}
                    </span>
                    <select
                      className="input py-1"
                      value={mapping[f.key] ?? ""}
                      onChange={(e) =>
                        setMapping((m) => ({ ...m, [f.key]: e.target.value === "" ? null : Number(e.target.value) }))
                      }
                    >
                      <option value="">nel file non c&apos;è</option>
                      {preview.headers.map((h, i) => (
                        <option key={i} value={i}>{h || `colonna ${i + 1}`}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <button className="btn-secondary mt-3" onClick={() => analyze(true)} disabled={pending}>
                Rileggi il file con queste colonne
              </button> <Aiuto k="import.conferma" />
            </details>

            {preview.issues.length > 0 && (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr><th>Riga</th><th>Esito</th><th>Perché</th></tr>
                  </thead>
                  <tbody>
                    {preview.issues.map((iss, i) => (
                      <tr key={i}>
                        <td className="font-mono">{iss.rowIndex}</td>
                        <td>
                          <span className={iss.status === "duplicate" ? "badge-warn" : "badge-danger"}>
                            {iss.status === "duplicate" ? "c'è già" : "da correggere"}
                          </span>
                        </td>
                        <td>{iss.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 3. conferma */}
            <div className="rounded-control border border-line p-4 space-y-3">
              <h3 className="text-sm font-semibold">3 · Salva</h3>
              <label className="flex items-start gap-2 text-sm">
                <input type="radio" name="mode" checked={mode === "partial"} onChange={() => setMode("partial")} className="mt-0.5" />
                <span>Salva solo le righe che vanno bene ({preview.validCount}) e lascia fuori le altre</span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input type="radio" name="mode" checked={mode === "strict"} onChange={() => setMode("strict")} className="mt-0.5" />
                <span>Tutto o niente: se anche una riga non va bene, non salvare nessuna riga</span>
              </label>
              <button className="btn-primary" onClick={commit} disabled={pending || preview.validCount === 0}>
                {pending ? "Salvo le righe: non chiudere la pagina" : "Salva le righe"}
              </button>
            </div>
          </div>
        )}

        {result && (
          <div className={`mt-4 rounded-control px-4 py-3 text-sm ${result.ok ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>
            <p className="font-semibold">{result.message}</p>
            {result.notes.length > 0 && (
              <div className="mt-2 text-ink">
                <p className="font-semibold text-xs uppercase">Da copiare adesso, dopo non si vede più:</p>
                <ul className="list-disc ml-5 mt-1 font-mono text-xs">
                  {result.notes.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
