"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { PAGINE_INTERNE, percorsoMenu } from "@/components/navModel";
import { elencoFileCondivisi, impostaRiservati, togliFileCondiviso, utentiRiservati, type FileSulSito } from "@/lib/fileCondivisiServer";
import { scaricaCondiviso } from "@/lib/fileCondivisi";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";

/**
 * Il nome della pagina: il titolo della zona di caricamento («Trascina qui…») sembra un ordine. Per una pagina che non è nel menu vale il
 * suo, non quello della voce: «Costi: fine mese» e «Costi: consuntivo» sarebbero diventate la stessa pagina.
 */
const nomePagina = (f: FileSulSito) => PAGINE_INTERNE.find((p) => p.href === f.pagina)?.label ?? percorsoMenu(f.pagina).split(" → ").at(-1)!;
const ora = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const giorno = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" });
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} MB` : `${Math.ceil(n / 1024)} KB`);

/** I file condivisi sul sito (ultimi 90 giorni) che questo utente può vedere, e per il super admin chi vede i riservati. */
export function SulSito({ superAdmin }: { superAdmin: boolean }) {
  const [file, setFile] = useState<FileSulSito[] | null>(null);
  const [errore, setErrore] = useState("");
  const [filtro, setFiltro] = useState("");
  const ricarica = () => elencoFileCondivisi().then(setFile).catch(() => { setFile([]); setErrore("Non riesco a leggere i file sul sito adesso. Ricarica la pagina."); });
  useEffect(() => { void ricarica(); }, []);
  const scarica = async (f: FileSulSito) => {
    try {
      const x = await scaricaCondiviso(f);
      const a = document.createElement("a"); a.href = URL.createObjectURL(x); a.download = x.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { setErrore(`Non riesco a scaricare ${f.nome}. ${erroreLeggendo(e)}`); }
  };
  const togli = async (f: FileSulSito) => {
    if (!window.confirm(`Gli altri non vedranno più «${f.nome}»; le copie già sui PC restano. Lo faccio?`)) return;
    try { await togliFileCondiviso(f.hash); await ricarica(); } catch (e) { setErrore(erroreSalvando(e)); }
  };
  if (!file) return <p className="text-sm text-ink-muted">Leggo i file sul sito…</p>;
  const sezioni = [...new Set(file.map(nomePagina))].sort();
  const vis = file.filter((f) => !filtro || nomePagina(f) === filtro);
  return (
    <section className="card flex flex-col gap-3 p-4 md:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold">Sul sito: {file.length} file<Guida cosa="I file trascinati nelle pagine da te e dai colleghi, negli ultimi 90 giorni." da="I file trascinati nelle pagine del sito." come="Vedi un file solo se puoi aprire la sua pagina; quelli con il lucchetto li vede solo chi è autorizzato. Dopo 90 giorni si cancellano, i dati salvati restano." perche="Per sapere chi ha caricato cosa e riprendere un file senza ricaricarlo." /></h2>
          <p className="text-sm text-ink-muted">Tuoi e dei colleghi. Dopo 90 giorni si cancellano: i dati già salvati restano.{file.some((f) => f.riservato) && " 🔒 = lo vede solo chi è autorizzato."}</p>
        </div>
        {sezioni.length > 1 && (
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Pagina
            <select className="input h-10 w-64" value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="">Tutte</option>{sezioni.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        )}
      </div>
      {errore && <p className="text-sm font-semibold text-danger">{errore}</p>}
      {vis.length === 0 ? <p className="text-sm text-ink-muted">{errore ? "L'elenco adesso non si legge." : "Ancora nessun file: qui trovi quelli trascinati nelle pagine."}</p> : (
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>File</th><th>Pagina</th><th>Caricato da</th><th>Quando</th><th>Resta fino al</th><th className="text-right">Dimensione</th><th></th></tr></thead>
            <tbody>{vis.map((f) => (
              <tr key={f.hash}>
                <td className="break-all">{f.riservato && <span title="Riservato: lo vedono solo le persone autorizzate" aria-label="Riservato">🔒 </span>}{f.nome}</td>
                <td><Link className="text-brand underline" href={f.pagina}>{nomePagina(f)}</Link></td>
                <td>{f.mio ? "te" : f.caricatoDa}</td><td className="whitespace-nowrap">{ora(f.caricatoIl)}</td><td>{giorno(f.scadeIl)}</td><td className="text-right">{kb(f.dimensione)}</td>
                <td className="whitespace-nowrap"><button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => scarica(f)}>Scarica</button>{f.puoTogliere && <> <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => togli(f)}>Togli dal sito</button></>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {superAdmin && <ChiVedeRiservati />}
    </section>
  );
}

function ChiVedeRiservati() {
  const [utenti, setUtenti] = useState<{ id: string; nome: string; scelto: boolean }[] | null>(null);
  const [salvato, setSalvato] = useState(false), [errore, setErrore] = useState("");
  useEffect(() => { utentiRiservati().then(setUtenti).catch(() => setUtenti([])); }, []);
  if (!utenti) return null;
  const cambia = async (id: string, scelto: boolean) => {
    const nuovi = utenti.map((u) => (u.id === id ? { ...u, scelto } : u));
    setUtenti(nuovi); setSalvato(false); setErrore("");
    try { await impostaRiservati(nuovi.filter((u) => u.scelto).map((u) => u.id)); setSalvato(true); } catch (e) { setErrore(erroreSalvando(e)); }
  };
  return (
    <div className="rounded-control border border-line p-3 text-sm">
      <p className="font-semibold">Chi vede i file riservati 🔒 (oltre a te)<Guida cosa="Chi può vedere i file con il lucchetto." da="Le scelte che fai qui: si salvano appena tocchi una spunta." come="Un file riservato lo vedi tu, chi l'ha caricato e chi ha la spunta qui." perche="I file riservati li vede solo chi decidi tu." /></p>
      <p className="text-xs text-ink-muted">Buste e costi del personale, file GLS, telefoni, DPI. Li vede solo il titolare, e chi scegli qui.</p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {utenti.length === 0 ? <span className="text-ink-muted">Nessun altro utente.</span> : utenti.map((u) => (
          <label key={u.id} className="flex min-h-[40px] items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={u.scelto} onChange={(e) => cambia(u.id, e.target.checked)} />{u.nome}</label>
        ))}
        {salvato && <span className="self-center text-xs text-ok">Salvato ✓</span>}
        {errore && <span role="alert" className="self-center text-xs text-danger">{errore}</span>}
      </div>
    </div>
  );
}
