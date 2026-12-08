"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { elencoFileCondivisi, impostaRiservati, togliFileCondiviso, utentiRiservati, type FileSulSito } from "@/lib/fileCondivisiServer";
import { scaricaCondiviso } from "@/lib/fileCondivisi";

const ora = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const giorno = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" });
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toLocaleString("it-IT", { maximumFractionDigits: 1 })} MB` : `${Math.ceil(n / 1024)} KB`);

/** I file condivisi sul sito (ultimi 90 giorni) che questo utente può vedere, e per il super admin chi vede i riservati. */
export function SulSito({ superAdmin }: { superAdmin: boolean }) {
  const [file, setFile] = useState<FileSulSito[] | null>(null);
  const [errore, setErrore] = useState("");
  const [filtro, setFiltro] = useState("");
  const ricarica = () => elencoFileCondivisi().then(setFile).catch(() => { setFile([]); setErrore("Non riesco a leggere i file sul sito: riprova tra poco."); });
  useEffect(() => { void ricarica(); }, []);
  const scarica = async (f: FileSulSito) => {
    try {
      const x = await scaricaCondiviso(f);
      const a = document.createElement("a"); a.href = URL.createObjectURL(x); a.download = x.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { setErrore(`Non riesco a scaricare ${f.nome}: ${e instanceof Error ? e.message : "riprova"}`); }
  };
  const togli = async (f: FileSulSito) => {
    if (!window.confirm(`Tolgo "${f.nome}" dal sito? Gli altri non lo vedranno più (le copie già sui PC restano).`)) return;
    try { await togliFileCondiviso(f.hash); await ricarica(); } catch { setErrore("Non riesco a toglierlo: riprova tra poco."); }
  };
  if (!file) return <p className="text-sm text-ink-muted">Lettura dei file sul sito…</p>;
  const sezioni = [...new Set(file.map((f) => f.sezione))].sort();
  const vis = file.filter((f) => !filtro || f.sezione === filtro);
  return (
    <section className="card flex flex-col gap-3 p-4 md:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold">Sul sito, ultimi 90 giorni ({file.length})<Guida cosa="I file trascinati nelle pagine da te e dai colleghi: chi li ha caricati, quando e fino a quando restano." da="I file trascinati nelle pagine del sito, tenuti sul sito per 90 giorni." come="Vedi un file solo se puoi aprire la pagina da cui è stato caricato; quelli con il lucchetto li vede solo chi è autorizzato. Dopo 90 giorni si cancellano." perche="Per sapere chi ha caricato cosa e riprendere un file senza ricaricarlo." /></h2>
          <p className="text-sm text-ink-muted">I file trascinati nelle pagine da te e dai colleghi. Li vedi se puoi aprire la pagina da cui sono stati caricati; quelli con il lucchetto solo chi è autorizzato. Dopo 90 giorni si cancellano: restano i riepiloghi salvati da ogni pagina.</p>
        </div>
        {sezioni.length > 1 && (
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Sezione
            <select className="input h-10 w-64" value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="">Tutte</option>{sezioni.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        )}
      </div>
      {errore && <p className="text-sm font-semibold text-danger">{errore}</p>}
      {vis.length === 0 ? <p className="text-sm text-ink-muted">Ancora nessun file sul sito: compaiono qui quelli trascinati nelle pagine da oggi in poi.</p> : (
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>File</th><th>Sezione</th><th>Caricato da</th><th>Quando</th><th>Resta fino al</th><th className="text-right">Dimensione</th><th></th></tr></thead>
            <tbody>{vis.map((f) => (
              <tr key={f.hash}>
                <td className="break-all">{f.riservato && <span title="Riservato: lo vedono solo le persone autorizzate" aria-label="Riservato">🔒 </span>}{f.nome}</td>
                <td><Link className="text-brand underline" href={f.pagina}>{f.sezione}</Link></td>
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
  const [salvato, setSalvato] = useState(false);
  useEffect(() => { utentiRiservati().then(setUtenti).catch(() => setUtenti([])); }, []);
  if (!utenti) return null;
  const cambia = async (id: string, scelto: boolean) => {
    const nuovi = utenti.map((u) => (u.id === id ? { ...u, scelto } : u));
    setUtenti(nuovi); setSalvato(false);
    await impostaRiservati(nuovi.filter((u) => u.scelto).map((u) => u.id)); setSalvato(true);
  };
  return (
    <div className="rounded-control border border-line p-3 text-sm">
      <p className="font-semibold">Chi vede i file riservati 🔒 (oltre a te)<Guida cosa="Gli altri utenti del sito, con una spunta su chi può vedere i file con il lucchetto." da="Le scelte che fai qui: si salvano appena tocchi una spunta." come="Un file è riservato quando la pagina da cui è stato caricato lo segna così (buste e costi del personale, file GLS, telefoni, DPI). Lo vedono tu, chi l'ha caricato e le persone spuntate qui; gli altri file li vede chi può aprire la pagina da cui arrivano." perche="Buste, costi del personale e gli altri file riservati li vede solo chi decidi tu." /></p>
      <p className="text-xs text-ink-muted">Buste e costi del personale, file GLS, telefoni, DPI. Lo vede solo il super admin.</p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {utenti.length === 0 ? <span className="text-ink-muted">Nessun altro utente.</span> : utenti.map((u) => (
          <label key={u.id} className="flex min-h-[40px] items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={u.scelto} onChange={(e) => cambia(u.id, e.target.checked)} />{u.nome}</label>
        ))}
        {salvato && <span className="self-center text-xs text-ok">Salvato</span>}
      </div>
    </div>
  );
}
