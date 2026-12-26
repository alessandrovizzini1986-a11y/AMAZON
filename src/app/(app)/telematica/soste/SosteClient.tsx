"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ScaricaExcel } from "@/components/panoramica/Grafici";
import { avvisa } from "@/lib/avvisi";
import { erroreSalvando } from "@/lib/erroreClient";
import { aMese, etichettaMese, meseScritto } from "@/lib/mesi";
import { diversi, quante, sommaDi, totaliPerAppalto } from "@/domain/righeTotale";
import { SENZA_AUTISTA, numeriSoste, riepilogoAutisti } from "@/domain/telematicaSoste";
import { quantoVicina } from "@/domain/telematicaVicine";
import { segnaSosta } from "./actions";
import { riassuntoAutisti } from "./sintesi";

export type RigaSosta = { id: string; giorno: string; station: string; targa: string; dalle: string; alle: string; minuti: number; luogo: string; tipo: string; persona: string | null; nome: string | null; autistaIgnoto: boolean; metri: number | null; stato: string; nota: string | null };

const it = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const STATO: Record<string, string> = { DA_VERIFICARE: "Da guardare", GIUSTIFICATO: "Giustificata", CONFERMATO: "Confermata" };
const TIPO: Record<string, string> = { CASA: "Vicino a casa", LUNGA: "Sosta lunga" };
const DA_SOSTE = "Il GPS dei furgoni e il log di GLS, che dice chi guidava.";
const nessuno = "—";
const ore = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`);
const eGls = (s: { station: string }) => s.station === "GLS";
const chi = (s: RigaSosta) => s.nome ?? (s.autistaIgnoto ? "nome del log non riconosciuto" : SENZA_AUTISTA.toLowerCase());

/** `sa` = il sito ha potuto guardare: se no un numero senza soste è un trattino, non zero. */
export function SosteClient({ righe, mese, conCasa, sa }: { righe: RigaSosta[]; mese: string; conCasa: string[]; sa: { casa: boolean; lunghe: boolean } }) {
  const router = useRouter();
  const [tipo, setTipo] = useState(""), [autista, setAutista] = useState(""), [targa, setTarga] = useState(""), [stato, setStato] = useState(""), [appalto, setAppalto] = useState("");
  // Amazon e GLS non si sommano mai: con tutti e due nel mese ogni numero e ogni totale è doppio, uno per appalto
  const case_ = new Set(conCasa), gruppi = totaliPerAppalto(righe, eGls).map((g) => ({ ...g, appalto: eGls(g.righe[0]) ? "GLS" : "Amazon", n: numeriSoste(g.righe), autisti: riepilogoAutisti(g.righe, case_) })), due = gruppi.length > 1;
  const n = numeriSoste(righe.filter((s) => s.tipo === "CASA")), saCasa = sa.casa || righe.some((s) => s.tipo === "CASA");
  const autisti = gruppi.flatMap((g) => g.autisti.map((a) => ({ ...a, appalto: g.appalto, nome: due && a.persona === null ? `${a.nome} (${g.appalto})` : a.nome })));
  const lista = righe.filter((s) => (!tipo || s.tipo === tipo) && (!autista || (s.persona ?? "?") === autista) && (!targa || s.targa === targa) && (!appalto || (appalto === "GLS") === eGls(s)) && (!stato || (stato === "CONTATE" ? s.stato !== "GIUSTIFICATO" : s.stato === stato)));
  const filtrata = !!(tipo || autista || targa || stato || appalto), totali = totaliPerAppalto(lista, eGls);
  const vai = (id: string) => { const el = document.getElementById(id); if (el instanceof HTMLDetailsElement) el.open = true; el?.scrollIntoView({ behavior: "smooth" }); };
  const mostra = (f: { tipo?: string; autista?: string; stato?: string; appalto?: string }) => { setAppalto(f.appalto ?? ""); setTipo(f.tipo ?? ""); setAutista(f.autista ?? ""); setTarga(""); setStato(f.stato ?? ""); vai("elenco"); };
  const segna = async (s: RigaSosta, nuovo: "GIUSTIFICATO" | "CONFERMATO" | "DA_VERIFICARE") => {
    const nota = nuovo === "DA_VERIFICARE" ? "" : window.prompt(nuovo === "GIUSTIFICATO" ? "Che motivo c'è? Per esempio: era la pausa" : "Vuoi aggiungere una nota? Puoi lasciarla vuota.", s.nota ?? "");
    if (nota === null) return;
    try { await segnaSosta({ id: s.id, stato: nuovo, nota }); router.refresh(); } catch (e) { avvisa(erroreSalvando(e), { tipo: "errore" }); }
  };
  const numero = (titolo: string, valore: string | { nome: string; valore: string; onClick: () => void }[], onClick: () => void, guida: React.ReactNode) => (
    <div className="card p-4">
      <div className="text-sm font-medium text-ink-muted">{titolo}{guida}</div>
      <div className="flex flex-wrap gap-x-4">{(typeof valore === "string" ? [{ nome: "", valore, onClick }] : valore).map((v) => (
        <button key={v.nome} type="button" onClick={v.onClick} className="mt-1 text-[26px] font-bold tabular-nums hover:underline">{v.valore}{v.nome && <span className="ml-1 text-sm font-semibold text-ink-muted">{v.nome}</span>}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
      ))}</div>
    </div>
  );
  const COLONNE = ["Giorno", "Station", "Targa", "Tipo", "Dalle", "Alle", "Minuti", "Dove", "Distanza da casa", "Guidava", "Stato", "Nota"];
  const nomiFiltro = [...new Map(autisti.map((a) => [a.persona ?? "?", a.persona === null ? SENZA_AUTISTA : a.nome])).entries()];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {numero("Soste vicino a casa", saCasa ? String(n.casa) : nessuno, () => mostra({ tipo: "CASA", stato: "CONTATE" }), <Guida cosa="Quante volte nel mese un furgone si è fermato vicino a casa di chi lo guidava." da={DA_SOSTE} come="Soste nella via di casa di chi guidava quel giorno, o in una via vicina, abbastanza lunghe da contare. Le giustificate non contano." perche="Sono quelle da guardare per prime. Il numero apre l'elenco già filtrato." />)}
        {numero("Autisti", saCasa ? String(n.autisti) : nessuno, () => vai("autisti"), <Guida cosa="Quanti autisti diversi si sono fermati vicino a casa." da={DA_SOSTE} come="Le persone delle soste vicino a casa del mese, contate una volta sola." perche="Dice se è l'abitudine di pochi. Il numero apre il mese autista per autista." />)}
        {numero("Tempo vicino a casa", saCasa ? ore(n.minuti) : nessuno, () => mostra({ tipo: "CASA", stato: "CONTATE" }), <Guida cosa="Quanto tempo in tutto i furgoni sono stati fermi vicino a casa di chi guidava." da={DA_SOSTE} come="La somma delle soste vicino a casa del mese, senza le giustificate." perche="Una sosta di venti minuti e una di due ore non pesano allo stesso modo." />)}
        {numero("Soste lunghe altrove", gruppi.some((g) => g.appalto === "Amazon") ? gruppi.map((g) => ({ nome: g.appalto, valore: String(g.n.lunghe), onClick: () => mostra({ tipo: "LUNGA", stato: "CONTATE", appalto: g.appalto }) })) : gruppi[0]?.n.lunghe || sa.lunghe ? String(gruppi[0]?.n.lunghe ?? 0) : nessuno, () => mostra({ tipo: "LUNGA", stato: "CONTATE" }), <Guida cosa="Le soste molto lunghe in un posto che non è casa, deposito, parcheggio o officina." da={DA_SOSTE} come="Soste del giro oltre la soglia scritta in «Come le trovo», senza le giustificate." perche="Possono essere la pausa, un guasto o un problema in consegna: vanno guardate una per una." />)}
      </div>

      <section id="elenco" className="card flex scroll-mt-28 flex-col gap-3 p-4">
        <h2 className="text-base font-semibold">Le soste, giorno per giorno<Guida cosa="Una riga per ogni sosta trovata: giorno, targa, orario, posto e chi guidava." da={DA_SOSTE} come="La targa apre la giornata del furgone, con tutto il percorso. «Vicino a casa» vuol dire casa di chi guidava quel giorno." perche="Per guardare ogni caso e segnarlo. Quelle giustificate restano in elenco ma non contano nei numeri." /></h2>
        <div className="flex flex-wrap items-end gap-2">
          {([["Quali soste", tipo, setTipo, Object.entries(TIPO)], ["Autista", autista, setAutista, nomiFiltro], ["Targa", targa, setTarga, [...new Set(righe.map((s) => s.targa))].sort().map((t) => [t, t])], ...(due || appalto ? [["Appalto", appalto, setAppalto, [["GLS", "GLS"], ["Amazon", "Amazon"]]]] : []), ["Stato", stato, setStato, [["CONTATE", "Tutte meno le giustificate"], ...Object.entries(STATO)]]] as [string, string, (v: string) => void, [string, string][]][]).map(([nome, valore, cambia, scelte]) => (
            <label key={nome} className="flex min-w-0 max-w-full flex-col gap-1 text-xs font-semibold text-ink-muted">{nome}
              <select className="input h-11 w-auto min-w-0 max-w-full text-sm font-normal text-ink" value={valore} onChange={(e) => cambia(e.target.value)}><option value="">{nome === "Targa" || nome === "Quali soste" ? "Tutte" : "Tutti"}</option>{scelte.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </label>
          ))}
          {filtrata && <button type="button" className="h-11 px-2 text-sm font-semibold text-brand underline" onClick={() => { setTipo(""); setAutista(""); setTarga(""); setStato(""); setAppalto(""); }}>Togli i filtri</button>}
          {lista.length > 0 && <ScaricaExcel file={`Soste del giro ${mese}`} testo="Scarica l'elenco in Excel" colonne={COLONNE} righe={lista.map((s) => [it(s.giorno), s.station, s.targa, TIPO[s.tipo] ?? s.tipo, s.dalle, s.alle, s.minuti, s.luogo, s.tipo !== "CASA" ? null : s.metri === null ? "stessa via" : quantoVicina(s.metri), chi(s), STATO[s.stato] ?? s.stato, s.nota])} totali={totali.map((t) => [t.nome, null, null, quante(t.righe.length, "sosta", "soste"), null, null, sommaDi(t.righe, (s) => s.minuti)])} />}
        </div>
        {!lista.length ? <p className="text-sm text-ink-muted">{filtrata ? "Niente con questi filtri." : sa.lunghe ? `Nessuna sosta da mostrare ${aMese(mese)}.` : `Le soste di ${meseScritto(mese)} non le ho ancora cercate.`}</p> : (
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Il giorno della sosta e la station del furgone." da="La telematica dei furgoni.">Giorno</ThSpiegato>
              <ThSpiegato cosa="Il furgone. La targa apre la sua giornata." da="La telematica dei furgoni.">Targa</ThSpiegato>
              <ThSpiegato cosa="Quando è cominciata e finita la sosta." da="La telematica dei furgoni." come="Due soste nello stesso posto con in mezzo uno spostamento di pochi metri contano come una sola.">Orario</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanto è durata." da="La telematica dei furgoni.">Durata</ThSpiegato>
              <ThSpiegato cosa="Via e comune, senza numero civico, e se è vicino a casa di chi guidava." da="La telematica dei furgoni e le buste paga (via e comune di casa).">Dove</ThSpiegato>
              <ThSpiegato cosa="Chi guidava quel furgone quel giorno." da="Il log di GLS." come="Il nome del log si confronta con le persone che il sito conosce. Con due autisti nello stesso giorno vale quello del giro in corso a quell'ora.">Guidava</ThSpiegato>
              <ThSpiegato cosa="Cosa ne hai deciso." da="Lo segni tu qui.">Stato</ThSpiegato>
              <th className="relative"><span className="sr-only">Azioni</span></th>
            </tr></thead>
            <tbody>{lista.map((s) => (
              <tr key={s.id}>
                <td className="whitespace-nowrap">{it(s.giorno)}<div className="text-xs text-ink-muted">{s.station}</div></td>
                <td className="font-mono"><Link href={`/telematica/giornata?station=${encodeURIComponent(s.station)}&giorno=${s.giorno}&targa=${encodeURIComponent(s.targa)}`} className="text-brand hover:underline" title="Apri la giornata del furgone">{s.targa}</Link></td>
                <td className="whitespace-nowrap tabular-nums">{s.dalle}–{s.alle}</td>
                <td className="whitespace-nowrap text-right tabular-nums">{ore(s.minuti)}</td>
                <td>{s.luogo}<div className={`text-xs ${s.tipo === "CASA" ? "font-semibold text-danger" : "text-ink-muted"}`}>{s.tipo === "CASA" ? (s.metri === null ? "nella via di casa sua" : `${quantoVicina(s.metri)} da casa sua`) : "sosta lunga"}</div></td>
                <td>{s.nome ?? <span className="text-ink-muted">{chi(s)}</span>}</td>
                <td>{STATO[s.stato] ?? s.stato}{s.nota && <div className="text-xs text-ink-muted">{s.nota}</div>}</td>
                <td><div className="flex flex-wrap justify-end gap-1">{s.stato !== "GIUSTIFICATO" && <button type="button" className="btn-secondary h-9 px-2 text-xs" onClick={() => segna(s, "GIUSTIFICATO")}>Va bene, c&apos;è un motivo</button>}{s.stato !== "CONFERMATO" && <button type="button" className="btn-secondary h-9 px-2 text-xs" onClick={() => segna(s, "CONFERMATO")}>Confermo la sosta</button>}{s.stato !== "DA_VERIFICARE" && <button type="button" className="h-9 px-2 text-xs underline" onClick={() => segna(s, "DA_VERIFICARE")}>Rimetti da guardare</button>}</div></td>
              </tr>
            ))}</tbody>
            <tfoot>{totali.map(({ nome, righe: lista }) => <tr key={nome} className="font-semibold"><td>{nome}</td><td>{quante(diversi(lista, (s) => s.targa), "furgone", "furgoni")}</td><td>{quante(lista.length, "sosta", "soste")}</td><td className="text-right tabular-nums">{ore(sommaDi(lista, (s) => s.minuti))}</td><td /><td>{quante(new Set(lista.flatMap((s) => (s.persona ? [s.persona] : []))).size, "autista", "autisti")}</td><td /><td /></tr>)}</tfoot>
          </table></div>
        )}
      </section>

      <Esplodi id="autisti" titolo={`${etichettaMese(mese)}, autista per autista`} riassunto={riassuntoAutisti(righe, sa.casa)}>
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-muted"><span>Tocca un nome per vedere le sue soste.<Guida cosa="Una riga per ogni autista con almeno una sosta nel mese: quante vicino a casa, quanto tempo, in quanti giorni, e quante soste lunghe altrove." da={DA_SOSTE} come="Le giustificate non contano e sono scritte a parte. Un trattino vuol dire che di quella persona il sito non sa dove abita: succede per i somministrati." perche="Una volta può capitare. Qui si vede chi lo fa spesso." /></span>
          {autisti.length > 0 && <ScaricaExcel file={`Soste del giro per autista ${mese}`} colonne={["Autista", "Soste vicino a casa", "Minuti vicino a casa", "Giorni", "Soste lunghe altrove", "Giustificate"]} righe={autisti.map((a) => [a.nome, a.casa, a.minuti, a.giorni, a.lunghe, a.giustificate])} totali={gruppi.map((g) => [g.nome, saCasa && g.appalto === "GLS" ? g.n.casa : null, saCasa && g.appalto === "GLS" ? g.n.minuti : null, saCasa && g.appalto === "GLS" ? sommaDi(g.autisti, (a) => a.giorni ?? 0) : null, g.n.lunghe, g.n.giustificate])} />}</div>
        {autisti.length > 0 && (
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Chi guidava. In fondo le soste di cui non si sa chi guidava." da="Il log di GLS.">Autista</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quante volte si è fermato vicino a casa." da={DA_SOSTE}>Vicino a casa</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanto tempo in tutto." da={DA_SOSTE}>Tempo</ThSpiegato>
              <ThSpiegato className="text-right" cosa="In quanti giorni diversi." da={DA_SOSTE}>Giorni</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Le soste lunghe in altri posti." da={DA_SOSTE}>Soste lunghe</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Le soste che hai giustificato: non sono contate nelle altre colonne." da="Lo stato segnato in questa pagina.">Giustificate</ThSpiegato>
            </tr></thead>
            <tbody>{autisti.map((a) => (
              <tr key={a.persona ?? a.nome}><td className="font-medium"><button type="button" className="text-left text-brand hover:underline" onClick={() => mostra({ autista: a.persona ?? "?", appalto: due ? a.appalto : "" })}>{a.nome}</button></td>
                <td className="text-right tabular-nums">{a.casa ?? nessuno}</td><td className="text-right tabular-nums">{a.minuti === null ? nessuno : ore(a.minuti)}</td><td className="text-right tabular-nums">{a.giorni ?? nessuno}</td><td className="text-right tabular-nums">{a.lunghe}</td><td className="text-right tabular-nums">{a.giustificate}</td></tr>
            ))}</tbody>
            <tfoot>{gruppi.map((g) => { const sua = saCasa && g.appalto === "GLS"; return (
              <tr key={g.nome} className="font-semibold"><td>{g.nome}</td><td className="text-right tabular-nums">{sua ? g.n.casa : nessuno}</td><td className="text-right tabular-nums">{sua ? ore(g.n.minuti) : nessuno}</td><td className="text-right tabular-nums">{sua ? sommaDi(g.autisti, (a) => a.giorni ?? 0) : nessuno}</td><td className="text-right tabular-nums">{g.n.lunghe}</td><td className="text-right tabular-nums">{g.n.giustificate}</td></tr>
            ); })}</tfoot>
          </table></div>
        )}
      </Esplodi>
    </>
  );
}
