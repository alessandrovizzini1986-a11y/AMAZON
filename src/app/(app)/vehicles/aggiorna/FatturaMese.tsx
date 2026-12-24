"use client";

import { useEffect, useState } from "react";
import { ConfrontoPrima } from "@/components/ConfrontoPrima";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { Guida } from "@/components/Guida";
import { SelettoreMese } from "@/components/SelettoreMese";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { leggiFatturaEuropcar, meseDaNome, type RigaFatturaNoleggio } from "@/domain/flotta/fattureNoleggio";
import { fatturaNoleggioPrima, salvaFatturaNoleggio } from "./actions";

const eur = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 0 });

/** Fattura del mese di Europcar come costo vero dei furgoni (Cruscotto, Conto economico, Situazione per stazione). */
export function FatturaMese({ passata, onSalvata }: { /** la fattura letta tra i file della flotta, da salvare come costo del mese */ passata: { file: File } | null; onSalvata: (f: File, mese: string) => void }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);
  const [letto, setLetto] = useState<{ file: File; mese: string; righe: RigaFatturaNoleggio[] } | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!letto);
  const leggi = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setErrore(null); setFatto(null); setLetto(null);
    try {
      const buf = await f.arrayBuffer();
      let righe: RigaFatturaNoleggio[] = [];
      for (const nome of await fogliDelFile(buf)) { try { righe = leggiFatturaEuropcar(await matriceFoglio(buf, nome)); if (righe.length) break; } catch { /* foglio senza fattura */ } }
      if (!righe.length) throw new Error('non trovo le colonne "Fattura", "TARGA", "Imponibile" e "CDC": serve la fattura Europcar del mese');
      setLetto({ file: f, mese: meseDaNome(f.name) ?? "", righe });
    } catch (e) { setErrore(e instanceof Error ? e.message : String(e)); } finally { setLavoro(false); }
  };
  useEffect(() => { if (passata) void leggi([passata.file]); }, [passata]); // eslint-disable-line react-hooks/exhaustive-deps
  const salva = async () => {
    if (!letto) return;
    if (!/^\d{4}-\d{2}$/.test(letto.mese)) { setErrore("indica il mese della fattura"); return; }
    setLavoro(true); setErrore(null);
    try {
      const r = await salvaFatturaNoleggio({ mese: letto.mese, righe: letto.righe, file: letto.file.name });
      setFatto(`Fattura Europcar salvata: Amazon ${eur(r.amazon.canone)} € (${r.amazon.mezzi} targhe), GLS ${eur(r.gls.canone)} € (${r.gls.mezzi} targhe), altri clienti ${eur(r.altri)} € non contati.${r.nonNostre.length ? ` Targhe non trovate sul sito (contano nel totale ma non in una station): ${r.nonNostre.join(", ")}.` : ""}`);
      onSalvata(letto.file, letto.mese); setLetto(null); router.refresh();
    } catch (e) { setErrore(e instanceof Error ? e.message : String(e)); } finally { setLavoro(false); }
  };
  const tot = (a: string) => letto ? letto.righe.filter((r) => r.appalto === a).reduce((t, r) => t + r.importo, 0) : 0;
  // confronto con la fattura di prima (stesso mese se già salvato, altrimenti l'ultimo): prima di salvare
  const [prima, setPrima] = useState<Awaited<ReturnType<typeof fatturaNoleggioPrima>> | undefined>(undefined);
  useEffect(() => {
    setPrima(undefined);
    if (!letto || !/^\d{4}-\d{2}$/.test(letto.mese)) return;
    fatturaNoleggioPrima({ mese: letto.mese }).then(setPrima).catch(() => setPrima(null));
  }, [letto]);
  const targhe = (a: string) => letto ? new Set(letto.righe.filter((r) => r.appalto === a).map((r) => r.targa)).size : 0;
  const mm = (m: string) => m.split("-").reverse().join("/");
  return (
    <section id="fattura-mese" className="card flex scroll-mt-28 flex-col gap-3 p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">Quanto ha fatturato Europcar questo mese?<Guida cosa={"Il punto dove trascini la fattura mensile di Europcar: diventa il costo vero dei suoi furgoni in quel mese."} da={"il file \"EUROPCAR <MESE> <ANNO>.xlsx\" che manda Europcar"} come={"Si legge l'imponibile di ogni riga e il CDC del cliente: 5569 = Amazon, 5565 = GLS, gli altri CDC sono altri clienti dell'agenzia e non contano. Ogni riga va alla station del furgone sul sito (o alla DS scritta in fattura). Nel mese della fattura, Cruscotto e Conto economico usano questi importi al posto dei canoni dei mezzi Europcar; la Situazione per stazione mostra il totale fatturato."} perche={"I canoni sul sito sono stime (e alcuni mezzi non ce l'hanno): la fattura dice quanto si paga davvero."} /></h2>
      <p className="text-sm text-ink-muted">Dalla fattura del mese viene il costo vero dei furgoni Europcar.</p>
      <Dropzone riservato titolo="Trascina qui la fattura Europcar del mese" tipi={["fattura-europcar"]} accept=".xlsx" lavoro={lavoro} onFiles={leggi} testo={<><code>EUROPCAR NOVEMBRE 2026.xlsx</code>: letta nel browser, al sito vanno solo targa, imponibile, CDC e numero di fattura (niente nomi dei conducenti).</>} />
      {errore && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}
      {fatto && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">{fatto}</p>}
      {letto && (
        <div ref={daConfermare} tabIndex={-1} className="scroll-mt-24 rounded-control border-2 border-warn p-4 text-sm outline-none">
          <NonAncoraSalvato bottone="Salva come costo del mese" />
          <p className="mb-2 mt-1"><b>{letto.file.name}</b>: {letto.righe.length} righe · Amazon {eur(tot("AMAZON"))} € · GLS {eur(tot("GLS"))} € · altri clienti {eur(tot("ALTRO"))} € (non contati)</p>
          <div className="flex flex-wrap items-end gap-2"><SelettoreMese etichetta="Mese della fattura" value={letto.mese} onChange={(m) => setLetto({ ...letto, mese: m })} ricorda={false} />
            <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>Salva come costo del mese</button>
            <button type="button" className="btn-secondary" onClick={() => setLetto(null)}>Annulla</button></div>
          {prima && (
            <div className="mt-3"><ConfrontoPrima titolo="Imponibile per cliente: prima e adesso" unita="€" prima={prima.stesso ? `${mm(prima.mese)} già salvata` : mm(prima.mese)} adesso={`fattura ${mm(letto.mese)}`}
              righe={["AMAZON", "GLS", "ALTRO"].map((a) => ({ voce: a === "ALTRO" ? "Altri clienti" : a === "AMAZON" ? "Amazon" : "GLS", prima: prima.perAppalto[a] ?? null, adesso: Math.round(tot(a) * 100) / 100 || null }))}
              nota={`Targhe in fattura: Amazon ${prima.targhe.AMAZON ?? 0} → ${targhe("AMAZON")}, GLS ${prima.targhe.GLS ?? 0} → ${targhe("GLS")}.${prima.stesso ? " Il mese è già salvato: salvando lo sostituisci." : ""}`} /></div>
          )}
          {prima === null && <p className="mt-2 text-xs text-ink-muted">Nessuna fattura Europcar salvata prima: niente da confrontare.</p>}
        </div>
      )}
    </section>
  );
}
