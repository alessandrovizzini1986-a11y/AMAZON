"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ZONA_HARMONY } from "@/domain/riconosciFile";
import { eServiceDetails, eWeeklyReport, leggiFileHarmony, type FileHarmony } from "@/domain/harmony";
import { giorniHarmonyNelSito, importaHarmony } from "./actions";

type Letto = { nome: string; estrattoIl: string; f: FileHarmony };
type NelSito = Awaited<ReturnType<typeof giorniHarmonyNelSito>>;

const n = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 0 });
const gg = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
const ora = (iso: string) => new Date(iso).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });
const diff = (x: number, p: number | null | undefined) => (p === null || p === undefined ? "nuovo" : x === p ? "uguale" : `${x > p ? "+" : ""}${n(x - p)}`);

/** Legge lo ZIP nel browser: i nomi dei driver servono solo a contare i driver della rotta e non lasciano il PC. */
async function leggiZip(file: File): Promise<Letto> {
  const { default: JSZip } = await import("jszip");
  const z = await JSZip.loadAsync(await file.arrayBuffer());
  const nomi = Object.keys(z.files).filter((x) => !z.files[x].dir);
  const sd = nomi.find(eServiceDetails);
  if (!sd) throw new Error(`${file.name}: non c'è il «Service Details Report». È lo ZIP dell'«Esportazione settimanale» di Harmony?`);
  const wr = nomi.find(eWeeklyReport);
  const f = leggiFileHarmony(await z.files[sd].async("string"), wr ? await z.files[wr].async("string") : null);
  if (!wr) f.avvisi.push("Nello ZIP non c'è il «Weekly Report»: i km non si possono controllare con il riepilogo di Amazon.");
  // l'ora dei file dentro lo ZIP è in UTC (verificato il 16/12/2026): JSZip la legge già così
  return { nome: file.name, estrattoIl: z.files[sd].date.toISOString(), f };
}

export function HarmonyZip() {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [letti, setLetti] = useState<Letto[]>([]);
  const [nelSito, setNelSito] = useState<NelSito>([]);
  const [errori, setErrori] = useState<string[]>([]);
  const [esito, setEsito] = useState<string>("");

  const leggi = async (files: File[]) => {
    setLavoro(true); setEsito(""); setErrori([]);
    const ok: Letto[] = [], err: string[] = [];
    for (const f of files) { try { ok.push(await leggiZip(f)); } catch (e) { err.push(e instanceof Error ? e.message : `${f.name}: file illeggibile`); } }
    setLetti(ok); setErrori(err);
    try { setNelSito(ok.length ? await giorniHarmonyNelSito(ok.flatMap((l) => l.f.giorni.map((g) => ({ data: g.data, stazione: g.stazione })))) : []); } catch { setNelSito([]); }
    setLavoro(false);
  };

  const salva = async () => {
    setLavoro(true);
    const frasi: string[] = [];
    try {
      for (const l of letti) {
        const kmControllo = Object.fromEntries(l.f.giorni.filter((g) => g.kmControllo !== null).map((g) => [`${g.stazione}|${g.data}`, g.kmControllo!]));
        const r = await importaHarmony({ nomeFile: l.nome, estrattoIl: l.estrattoIl, rotte: l.f.rotte, kmControllo, avvisi: l.f.avvisi });
        frasi.push(`${l.f.stazione}: ${r.giorni.length - r.saltati} giorni salvati (${n(r.km)} km)${r.saltati ? `, ${r.saltati} lasciati come sono perché nel sito c'è un file estratto dopo` : ""}`);
      }
      setEsito(`Fatto. ${frasi.join(" · ")}.`); setLetti([]); setNelSito([]);
      router.refresh();
    } catch (e) {
      setEsito(`Fermato: ${e instanceof Error ? e.message : String(e)}. Ricaricando lo stesso file non si creano doppioni.`);
    } finally { setLavoro(false); }
  };

  const giaNelSito = (st: string, d: string) => nelSito.find((x) => x.stazione === st && x.data === d);
  return (
    <div className="flex flex-col gap-3">
      <Dropzone titolo={ZONA_HARMONY} tipi={["harmony"]} accept=".zip,application/zip" multiple lavoro={lavoro} onFiles={leggi} condividi={false}
        testo={<>Lo ZIP «PROF Weekly Report-AAAA-MM-GG.zip» del pulsante <b>Esportazione settimanale</b> di Harmony, uno per station (anche più insieme). Si legge qui nel browser: al sito arrivano solo rotte, km e pacchi, senza i nomi dei driver.</>} />
      {errori.map((e) => <p key={e} className="text-sm text-danger">{e}</p>)}
      {letti.length > 0 && (
        <div className="rounded-control border border-line p-3">
          <p className="mb-2 font-semibold">Anteprima: controlla e poi salva</p>
          {letti.map((l) => (
            <div key={l.nome} className="mb-3">
              <p className="text-xs text-ink-muted">{l.nome} · settimana dal {gg(l.f.settimana)} · estratto il {ora(l.estrattoIl)} · {n(l.f.righe)} righe del file</p>
              {l.f.avvisi.map((a) => <p key={a} className="text-xs text-warn">{a}</p>)}
              <div className="overflow-x-auto">
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Station e giorno del file." da="CSV «Service Details Report» dello ZIP">Giorno</ThSpiegato>
                    <ThSpiegato cosa="Rotte pagate del giorno, SWA comprese." come="Una per percorso; con due driver conta una; se ci sono righe «Escluso? = no» valgono solo quelle; le rotte solo «sì» contano e sono provvisorie.">Rotte</ThSpiegato>
                    <ThSpiegato cosa="Km pagati da Amazon (Indennità Distanza Totale)." come="Somma delle righe tenute: una cella vuota è zero.">Km pagati</ThSpiegato>
                    <ThSpiegato cosa="SWA = MFN Pickup (rotte SWAIN…), e i loro km.">SWA</ThSpiegato>
                    <ThSpiegato cosa="Rotte che hanno solo righe «Escluso? = sì»: contate come pagate, in attesa che Amazon le confermi.">Provvisorie</ThSpiegato>
                    <ThSpiegato cosa="Km del riepilogo di Amazon (CSV «Weekly Report»), che non conta le rotte escluse." come="Deve essere uguale ai km pagati meno quelli delle provvisorie.">Controllo</ThSpiegato>
                    <ThSpiegato cosa="Cosa c'è oggi nel sito per lo stesso giorno, e la differenza." come="Il giorno si sostituisce tutto, solo se il file è estratto dopo quello salvato.">Nel sito ora</ThSpiegato>
                  </tr></thead>
                  <tbody>{l.f.giorni.map((g) => {
                    const s = giaNelSito(g.stazione, g.data);
                    const vecchio = s && s.estrattoIl > l.estrattoIl;
                    return (
                      <tr key={`${g.stazione}${g.data}`}>
                        <td>{g.stazione} {gg(g.data)}</td>
                        <td className="tabular-nums">{n(g.rotte)}{g.daVerificare ? <span className="text-warn"> (+{g.daVerificare} da decidere)</span> : null}</td>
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
