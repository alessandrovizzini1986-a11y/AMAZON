"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ZONA_HARMONY } from "@/domain/riconosciFile";
import { annullateDi, annullateTipiDi, kmControlloDi, leggiZipHarmony, type ZipHarmony } from "@/lib/portale-sync/harmonyZip";
import { erroreSalvando } from "@/lib/erroreClient";
import { giorniHarmonyNelSito, importaHarmony } from "./actions";

type Letto = ZipHarmony;
type NelSito = Awaited<ReturnType<typeof giorniHarmonyNelSito>>;

const n = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 0, useGrouping: "always" });
const gg = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
const ora = (iso: string) => new Date(iso).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });
const diff = (x: number, p: number | null | undefined) => (p === null || p === undefined ? "nuovo" : x === p ? "uguale" : `${x > p ? "+" : ""}${n(x - p)}`);

const leggiZip = async (file: File): Promise<Letto> => leggiZipHarmony(await file.arrayBuffer(), file.name);

export function HarmonyZip() {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [letti, setLetti] = useState<Letto[]>([]);
  const daConfermare = useDaConfermare<HTMLDivElement>(letti.length > 0);
  const [nelSito, setNelSito] = useState<NelSito>([]);
  const [errori, setErrori] = useState<string[]>([]);
  const [esito, setEsito] = useState<string>("");

  const leggi = async (files: File[]) => {
    setLavoro(true); setEsito(""); setErrori([]);
    const ok: Letto[] = [], err: string[] = [];
    for (const f of files) { try { ok.push(await leggiZip(f)); } catch (e) { err.push(e instanceof Error ? e.message : `${f.name}: non si apre. Riscaricalo da Harmony e riprova.`); } }
    setLetti(ok); setErrori(err);
    try { setNelSito(ok.length ? await giorniHarmonyNelSito(ok.flatMap((l) => l.f.giorni.map((g) => ({ data: g.data, stazione: g.stazione })))) : []); } catch { setNelSito([]); }
    setLavoro(false);
  };

  const salva = async () => {
    setLavoro(true);
    const frasi: string[] = [];
    try {
      for (const l of letti) {
        const kmControllo = kmControlloDi(l.f);
        const r = await importaHarmony({ nomeFile: l.nome, estrattoIl: l.estrattoIl, rotte: l.f.rotte, kmControllo, annullate: annullateDi(l.f), annullateTipi: annullateTipiDi(l.f), avvisi: l.f.avvisi });
        frasi.push(`${l.f.stazione}: ${r.giorni.length - r.saltati} giorni salvati (${n(r.km)} km)${r.saltati ? `, ${r.saltati} lasciati com'erano perché il sito ha già un file più nuovo` : ""}`);
      }
      setEsito(`Salvato ✓ ${frasi.join(" · ")}.`); setLetti([]); setNelSito([]);
      router.refresh();
    } catch (e) {
      setEsito(`${erroreSalvando(e)} Se ricarichi lo stesso file non si creano doppioni.`);
    } finally { setLavoro(false); }
  };

  const giaNelSito = (st: string, d: string) => nelSito.find((x) => x.stazione === st && x.data === d);
  return (
    <div className="flex flex-col gap-3">
      <Dropzone compatta titolo={ZONA_HARMONY} tipi={["harmony"]} accept=".zip,application/zip" multiple lavoro={lavoro} onFiles={leggi} condividi={false}
        testo={<>Il file «PROF Weekly Report-….zip» del pulsante <b>Esportazione settimanale</b> di Harmony, uno per station, anche più insieme. Il sito tiene solo rotte, km e pacchi, senza i nomi degli autisti.</>} />
      {errori.map((e) => <p key={e} className="text-sm text-danger">{e}</p>)}
      {letti.length > 0 && (
        <div ref={daConfermare} tabIndex={-1} className="scroll-mt-24 rounded-control border-2 border-warn p-3 outline-none">
          <NonAncoraSalvato bottone="Conferma e salva" piu={letti.length > 1} />
          <p className="mb-2 mt-1 font-semibold">Controlla, poi salva</p>
          {letti.map((l) => (
            <div key={l.nome} className="mb-3">
              <p className="text-xs text-ink-muted">{l.nome} · settimana dal {gg(l.f.settimana)} · estratto il {ora(l.estrattoIl)} · {n(l.f.righe)} righe del file</p>
              {l.f.avvisi.map((a) => <p key={a} className="text-xs text-warn">{a}</p>)}
              <div className="overflow-x-auto">
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Station e giorno del file." da="file «Service Details Report»">Giorno</ThSpiegato>
                    <ThSpiegato cosa="Rotte pagate del giorno, SWA comprese." come="Una rotta con due autisti conta una, ogni rescue conta una. Le rotte che Amazon non ha ancora confermato contano e sono provvisorie.">Rotte</ThSpiegato>
                    <ThSpiegato cosa="Km pagati da Amazon (Indennità Distanza Totale)." come="Una cella vuota nel file vale zero.">Km pagati</ThSpiegato>
                    <ThSpiegato cosa="I ritiri SWA (MFN) e i loro km.">SWA</ThSpiegato>
                    <ThSpiegato cosa="Rotte contate come pagate, in attesa che Amazon le confermi.">Provvisorie</ThSpiegato>
                    <ThSpiegato cosa="I km del riepilogo di Amazon (Weekly Report), che non conta le provvisorie." come="Devono essere uguali ai km pagati meno quelli delle provvisorie.">Km come Amazon</ThSpiegato>
                    <ThSpiegato cosa="Cosa ha già il sito per lo stesso giorno, e la differenza." come="Un file più vecchio non sostituisce mai uno più nuovo.">Nel sito ora</ThSpiegato>
                  </tr></thead>
                  <tbody>{l.f.giorni.map((g) => {
                    const s = giaNelSito(g.stazione, g.data);
                    const vecchio = s && s.estrattoIl > l.estrattoIl;
                    return (
                      <tr key={`${g.stazione}${g.data}`}>
                        <td>{g.stazione} {gg(g.data)}</td>
                        <td className="tabular-nums">{n(g.rotte)}{g.daVerificare ? <span className="text-ink-muted"> (di cui {g.daVerificare} {g.daVerificare === 1 ? "esclusa, contata come pagata" : "escluse, contate come pagate"})</span> : null}{g.annullateAmzl ? <span className="block text-xs text-ink-muted">+ {g.annullateAmzl} {g.annullateAmzl === 1 ? "tagliata" : "tagliate"} la mattina</span> : null}</td>
                        <td className="tabular-nums">{n(g.km)}</td>
                        <td className="tabular-nums">{g.rotteSwa ? `${g.rotteSwa} · ${n(g.kmSwa)} km` : "—"}{g.swaMancanti.length ? <span className="block text-xs text-warn">mancano {g.swaMancanti.join(", ")}</span> : null}</td>
                        <td className="tabular-nums">{g.provvisorie || "—"}</td>
                        <td className="tabular-nums">{g.kmControllo === null ? "—" : n(g.kmControllo)}</td>
                        <td className="tabular-nums">{!s ? "nuovo" : vecchio ? <span className="text-warn">resta quello del {ora(s.estrattoIl)} (più recente)</span> : <>{n(s.rotte)} rotte, {n(s.km)} km → {diff(g.km, s.km)} km</>}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>Conferma e salva</button>
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => { setLetti([]); setNelSito([]); }}>Annulla</button>
          </div>
        </div>
      )}
      {esito && <p className="text-sm">{esito}</p>}
    </div>
  );
}
