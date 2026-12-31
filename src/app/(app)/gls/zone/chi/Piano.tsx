"use client";

import { useMemo, useState } from "react";
import { daElenchi, piano } from "@/domain/gls/chiInZona";
import { indirizzoZona, zonaScritta } from "@/domain/gls/zone";
import type { ZonaDisegnata } from "@/domain/gls/mappaZone";
import type { DatiChiInZona } from "@/lib/gls/chiInZona";
import { MappaColori } from "../MappaColori";
import { COLORE_PIANO, comeCoperta, conosciuta, frasePiano, testoPiano } from "./sintesi";

const pill = (on: boolean) => `inline-flex min-h-[40px] items-center rounded-full border px-3.5 text-[14px] font-semibold ${on ? "border-danger bg-danger-soft text-danger" : "border-line bg-surface-raised"}`;
const senzaAccenti = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** «Chi manca oggi?»: si segna chi non c'è e il piano si rifà subito, nel browser. Non salva e non manda niente. */
export function Piano({ d, giorno, confini }: { d: DatiChiInZona; giorno: string; confini: Pick<ZonaDisegnata, "codice" | "anelli" | "centro">[] }) {
  const a = useMemo(() => daElenchi(d.abilita), [d.abilita]);
  const [via, setVia] = useState<ReadonlySet<string>>(() => new Set(d.persone.filter((p) => p.altriGiri).map((p) => p.chi)));
  const [ferme, setFerme] = useState<ReadonlySet<string>>(() => new Set(d.zone.filter((z) => !z.abituale).map((z) => z.codice)));
  const [cerca, setCerca] = useState(""), [copiato, setCopiato] = useState<boolean | null>(null);
  const gira = (s: ReadonlySet<string>, k: string) => { const n = new Set(s); if (!n.delete(k)) n.add(k); setCopiato(null); return n; };
  const zone = d.zone.filter((z) => !ferme.has(z.codice)), presenti = d.persone.filter((p) => !via.has(p.chi)).map((p) => p.chi);
  const p = useMemo(() => piano(a, d.zone.filter((z) => !ferme.has(z.codice)), d.persone.filter((x) => !via.has(x.chi)).map((x) => x.chi)), [a, d, ferme, via]);
  const nome = (k: string) => d.nomi[k] ?? "Nome non trovato", f = frasePiano(p), di = new Map(d.zone.map((z) => [z.codice, z])), cambi = p.righe.filter((r) => !r.solito), soliti = p.righe.filter((r) => r.solito);
  const q = senzaAccenti(cerca.trim()), solitiGiri = d.persone.filter((x) => !x.altriGiri), altri = d.persone.filter((x) => x.altriGiri), mancano = solitiGiri.filter((x) => via.has(x.chi)), trovati = q ? solitiGiri.filter((x) => !via.has(x.chi) && senzaAccenti(x.nome).includes(q)).slice(0, 8) : [];
  const perche = (z: string) => { const t = di.get(z)?.titolare; if (!t) return "non ha un titolare fisso"; const altrove = p.righe.find((r) => r.chi === t); return altrove ? `${nome(t)} oggi va in ${altrove.zona}` : `${nome(t)} non c'è`; };
  const forme = useMemo(() => {
    const righe = new Map(p.righe.map((r) => [r.zona, r])), zona = new Map(d.zone.map((z) => [z.codice, z]));
    return confini.map((c) => { const r = righe.get(c.codice), s = comeCoperta(r); return { ...c, titolo: zonaScritta(c.codice, zona.get(c.codice)?.nome ?? null), tinta: COLORE_PIANO[s].tinta, spenta: s === "ferma", stato: s, href: indirizzoZona(c.codice), riga: !r ? "oggi non esce" : !r.chi ? "nessuno" : `${d.nomi[r.chi] ?? "Nome non trovato"}, ${conosciuta(r.livello!, r.giornate)}` }; });
  }, [confini, d, p]);
  const legenda = Object.entries(COLORE_PIANO).map(([k, c]) => ({ ...c, quanti: forme.filter((x) => x.stato === k).length })).filter((c) => c.quanti), senza = p.righe.filter((r) => !confini.some((c) => c.codice === r.zona)).map((r) => r.zona);
  return (
    <section id="oggi" className="card scroll-mt-28 p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">Chi manca oggi?</h2>
      <p className="mt-1 text-[15px]">Scrivi il nome di chi non c&apos;è: il sito dice subito chi mandare al suo posto.</p>
      <label className="mt-3 block"><span className="sr-only">Cerca un autista</span><input value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Nome di chi manca" autoComplete="off" className="input w-full max-w-md" /></label>
      {q && <div className="mt-2 flex flex-wrap gap-2">{trovati.length ? trovati.map((x) => <button key={x.chi} type="button" onClick={() => { setVia((s) => gira(s, x.chi)); setCerca(""); }} className={pill(false)}>{x.nome}</button>) : <p className="text-[14px] text-ink-muted">Nessun autista con questo nome tra quelli usciti nelle ultime tre settimane.</p>}</div>}
      {mancano.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-[14px] font-semibold">Mancano:</span>{mancano.map((x) => <button key={x.chi} type="button" aria-label={`${x.nome}: torna presente`} onClick={() => setVia((s) => gira(s, x.chi))} className={pill(true)}>{x.nome} ✕</button>)}</div>}

      <div role="status" className={`mt-4 rounded-control border-l-4 px-3 py-2 ${f.tono === "ok" ? "border-ok bg-ok-soft" : "border-warn bg-warn-soft"}`}><p className="text-[17px] font-semibold leading-snug">{f.testo}</p>
        <p className="mt-0.5 text-[14px] text-ink-muted">{zone.length} zone, {presenti.length} autisti presenti, {p.liberi.length} ancora liberi.</p></div>
      {cambi.length > 0 && <ul className="mt-3 divide-y divide-line">{cambi.map((r) => <li key={r.zona} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5"><span className="min-w-0"><b className="text-[16px]">{zonaScritta(r.zona, di.get(r.zona)?.nome ?? null)}: {r.chi ? nome(r.chi) : "nessuno"}</b><span className="block text-[14px] text-ink-muted">{perche(r.zona)}</span></span>
        {r.livello && <span className={`text-[14px] ${r.livello === "mai" || r.livello === "provato" ? "font-semibold text-warn" : ""}`}>{conosciuta(r.livello, r.giornate)}</span>}</li>)}</ul>}
      <div className="mt-3 flex flex-wrap items-center gap-3"><button type="button" className="btn-secondary" onClick={() => { navigator.clipboard.writeText(testoPiano(p, d.zone, nome, giorno)).then(() => setCopiato(true), () => setCopiato(false)); }}>Copia chi va dove</button><span role="status" className="text-[14px]">{copiato ? "Copiato: incollalo dove vuoi." : copiato === false ? "Non riesco a copiare da questo browser." : ""}</span></div>

      {forme.length > 0 && <div id="mappa" className="mt-4 scroll-mt-28"><h3 className="mb-2 text-[17px] font-semibold">Il piano sulla mappa</h3><MappaColori forme={forme} legenda={legenda} invito="Tocca una zona per vedere chi ci va oggi." />
        {senza.length > 0 && <p className="text-[14px] text-ink-muted">Non {senza.length === 1 ? "è disegnata" : "sono disegnate"}: {senza.join(", ")}.</p>}</div>}

      <details className="mt-3"><summary className="cursor-pointer py-2 font-semibold text-brand">Le {soliti.length} zone con l&apos;autista di sempre</summary><ul className="grid gap-x-6 gap-y-1 py-2 text-[14.5px] sm:grid-cols-2 lg:grid-cols-3">{soliti.map((r) => <li key={r.zona}><b>{r.zona}</b> {nome(r.chi!)}</li>)}</ul></details>
      <details><summary className="cursor-pointer py-2 font-semibold text-brand">Chi è ancora libero ({p.liberi.length})</summary><p className="py-2 text-[14.5px]">{p.liberi.map(nome).join(", ") || "Nessuno."}</p></details>
      {altri.length > 0 && <details><summary className="cursor-pointer py-2 font-semibold text-brand">Chi di solito fa volume o ritiri ({altri.length})</summary><p className="pb-2 text-[14.5px]">Non sono nel conto. Tocca un nome per usarlo oggi in una zona.</p><div className="flex flex-wrap gap-2 pb-2">{altri.map((x) => <button key={x.chi} type="button" aria-pressed={!via.has(x.chi)} onClick={() => setVia((s) => gira(s, x.chi))} className={via.has(x.chi) ? pill(false) : "inline-flex min-h-[40px] items-center rounded-full border border-brand bg-brand-light px-3.5 text-[14px] font-semibold text-brand"}>{via.has(x.chi) ? x.nome : `${x.nome} ✓`}</button>)}</div></details>}
      <details><summary className="cursor-pointer py-2 font-semibold text-brand">Quali zone escono oggi ({zone.length} su {d.zone.length})</summary><p className="pb-2 text-[14.5px]">Tocca una zona per toglierla o rimetterla. Di partenza ci sono quelle uscite almeno metà degli ultimi giorni.</p><div className="flex flex-wrap gap-2 pb-2">{d.zone.map((z) => <button key={z.codice} type="button" aria-pressed={!ferme.has(z.codice)} onClick={() => setFerme((s) => gira(s, z.codice))} className={ferme.has(z.codice) ? `${pill(false)} text-ink-muted line-through` : "inline-flex min-h-[40px] items-center rounded-full border border-brand bg-brand-light px-3.5 text-[14px] font-semibold text-brand"}>{z.codice}</button>)}</div></details>
    </section>
  );
}
