"use client";

import { useEffect, useState } from "react";
import { Guida } from "@/components/Guida";
import { ETICHETTA_SIGLA, type SiglaTrovata } from "@/domain/presenze/sigle";
import { proponiSigla, statoSigle, type SiglaVista } from "../sigleActions";

const ggmm = (d: string) => d.slice(5).split("-").reverse().join("/");

/**
 * Le sigle della riga RIPOSO che il sito non conosce, trovate dalla verifica appena fatta (richiesta n. 9 del sito).
 * Il sito non decide: chiede a chi fa la verifica cosa vogliono dire, e la risposta va al titolare. Finché lui non
 * approva, la riga resta tra gli errori.
 */
export function SigleDaSpiegare({ trovate }: { trovate: SiglaTrovata[] }) {
  const [note, setNote] = useState<Map<string, SiglaVista>>(new Map());
  const [letto, setLetto] = useState(false);
  const [errore, setErrore] = useState("");
  const chiavi = trovate.map((t) => t.sigla).join("|");

  useEffect(() => {
    let vivo = true;
    setLetto(false);
    statoSigle(trovate.map((t) => t.sigla)).then((r) => { if (vivo) { setNote(new Map(r.map((x) => [x.sigla, x]))); setLetto(true); } }).catch(() => { if (vivo) setLetto(true); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiavi]);

  if (!trovate.length) return null;
  const daSpiegare = trovate.filter((t) => !note.has(t.sigla));

  const manda = async (t: SiglaTrovata, fd: FormData) => {
    setErrore("");
    const giustifica = fd.get("giustifica");
    if (giustifica !== "si" && giustifica !== "no") { setErrore(`Per «${t.sigla}» scegli se spiega una giornata senza rotta oppure no.`); return; }
    try {
      const r = await proponiSigla({ sigla: t.sigla, significato: String(fd.get("significato") ?? ""), giustifica: giustifica === "si", esempi: t.esempi });
      setNote((m) => new Map(m).set(r.sigla, r));
    } catch (e) { setErrore(e instanceof Error ? e.message.replace(/^.*"message":\s*"([^"]+)".*$/s, "$1") : "Non sono riuscito a salvare: riprova."); }
  };

  return (
    <section className="card flex flex-col gap-3 border-warn p-4 md:p-5" aria-label="Sigle che il sito non conosce">
      <h2 className="text-[19px] font-semibold">Sigle che non conosco ({trovate.length})<Guida
        cosa="Le sigle scritte nella riga RIPOSO del tracking che il sito non conosce, nei giorni in cui potrebbero spiegare un errore (ore senza rotta, o trasferta senza rotta)."
        da="La verifica appena fatta, sui tracking caricati in Archivio file."
        come="Più sigle nella stessa cella, per esempio «P+VM», si leggono una per una. Se anche una sola è un giustificativo conosciuto, la giornata è a posto e qui non compare niente."
        perche="Il sito non decide da solo cosa vuol dire una sigla nuova: lo chiede a te, e il titolare approva. Fino ad allora la riga resta tra gli errori." /></h2>
      <p className="text-sm text-ink-muted">
        {!letto ? "Controllo se qualcuno le ha già spiegate…" : daSpiegare.length
          ? "Dimmi cosa vogliono dire. La risposta va al titolare: quando approva, il sito le usa dalla verifica dopo. Fino ad allora le righe restano tra gli errori."
          : "Sono già state spiegate tutte: qui sotto vedi a che punto sono."}
      </p>
      {errore && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{errore}</p>}
      <ul className="flex flex-col gap-3">
        {trovate.map((t) => {
          const n = note.get(t.sigla);
          return (
            <li key={t.sigla} className="rounded-control border border-line p-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-base font-bold">{t.sigla}</span>
                <span className="text-sm text-ink-muted">trovata {t.volte === 1 ? "una volta" : `${t.volte} volte`}: {t.esempi.map((e) => `${e.station} il ${ggmm(e.giorno)}${e.cella.toUpperCase() !== t.sigla ? ` («${e.cella}»)` : ""}`).join(", ")}{t.volte > t.esempi.length ? "…" : ""}</span>
              </div>
              {n ? (
                <p className="mt-1.5 text-sm">
                  <span className={n.stato === "APPROVATA" ? "badge-ok" : n.stato === "RIFIUTATA" ? "badge-neutral" : "badge-warn"}>{ETICHETTA_SIGLA[n.stato]}</span>{" "}
                  {n.propostaDa} ha scritto: «{n.significato}».
                  {n.stato === "APPROVATA" && " Rifai la verifica: adesso il sito la conosce."}
                  {n.stato === "RIFIUTATA" && ` Non va usata nei tracking${n.nota ? `: ${n.nota}` : "."} Correggi la cella nel file.`}
                </p>
              ) : letto && (
                <form className="mt-2 flex flex-col gap-2" action={(fd) => manda(t, fd)}>
                  <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Cosa vuol dire «{t.sigla}»?
                    <input name="significato" required minLength={3} maxLength={200} className="input h-10 w-full sm:max-w-md" placeholder="per esempio: visita medica" />
                  </label>
                  <fieldset className="flex flex-col gap-1 text-sm">
                    <legend className="text-xs font-semibold text-ink-muted">Chi ha questa sigla ha lavorato quel giorno, anche se non era in rotta su Amazon?</legend>
                    <label className="flex items-center gap-2"><input type="radio" name="giustifica" value="si" /> Sì: ha lavorato, ma non in rotta (visita, corso, ufficio…)</label>
                    <label className="flex items-center gap-2"><input type="radio" name="giustifica" value="no" /> No: è un riposo, un&apos;assenza o un turno, non spiega le ore</label>
                  </fieldset>
                  <span><button className="btn-primary h-10">Manda al titolare</button></span>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
