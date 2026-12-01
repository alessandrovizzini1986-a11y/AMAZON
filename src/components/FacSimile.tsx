/** Un fac-simile del Compliance Tool mostrato dentro la pagina: il PDF si vede su computer, su telefono resta il link. */
export const urlFacSimile = (file: string, vista = true) => `/api/compliance/fac-simile/${encodeURIComponent(file)}${vista ? "?vista=1" : ""}`;

export function FacSimile({ file, titolo, alto = 520 }: { file: string; titolo: string; alto?: number }) {
  const pdf = file.toLowerCase().endsWith(".pdf");
  return (
    <div className="flex flex-col gap-2">
      {/* loading="lazy": il PDF si scarica solo quando ci si arriva scorrendo */}
      {pdf && <iframe src={urlFacSimile(file)} title={`Fac-simile: ${titolo}`} loading="lazy" className="hidden w-full rounded-control border border-line md:block" style={{ height: alto }} />}
      <p className="text-sm">
        <a className="font-semibold text-brand underline" href={urlFacSimile(file, pdf)} target={pdf ? "_blank" : undefined} rel="noreferrer">{pdf ? "Apri il fac-simile in un'altra scheda" : "Scarica il modello"}</a>
        <span className="text-ink-muted"> · {titolo}</span>
      </p>
    </div>
  );
}
