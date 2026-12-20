"use client";
import { useEffect, useState, type ReactNode } from "react";
import { codiceSegnalibro, NOME_PREFERITO_TELEFONO, PORTALE, PROVA_PREFERITO } from "@/lib/portale-sync/giro";

type Guida = "android" | "iphone";
type Browser = { guida: Guida; nome: string; avviso?: string; telefono: boolean };

/** Quale guida mostrare: si legge dal browser, e si può cambiare a mano. */
function riconosci(ua: string, tocchi: number): Browser {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && tocchi > 1);
  if (ios) {
    if (/CriOS|FxiOS|EdgiOS/.test(ua)) return { guida: "iphone", nome: "iPhone", telefono: true, avviso: "Stai usando un browser diverso da Safari. Su iPhone il preferito è più comodo con Safari (parte con un tocco dai segnalibri): apri questa pagina con Safari e fai lì anche il login ad Amazon." };
    return { guida: "iphone", nome: "iPhone con Safari", telefono: true };
  }
  if (/Android/.test(ua)) {
    if (/Firefox/.test(ua)) return { guida: "android", nome: "Android", telefono: true, avviso: "Con Firefox sul telefono i preferiti di questo tipo non partono. Apri questa pagina con Chrome e fai lì anche il login ad Amazon." };
    if (/SamsungBrowser/.test(ua)) return { guida: "android", nome: "Android", telefono: true, avviso: "Stai usando il browser Samsung, che non ho potuto provare. Apri questa pagina con Chrome e fai lì anche il login ad Amazon." };
    return { guida: "android", nome: "Android con Chrome", telefono: true };
  }
  return { guida: "android", nome: "computer", telefono: false };
}

/** Disegno schematico dello schermo del telefono: fa vedere dove toccare. Non è una foto: i menu veri possono avere un aspetto un po' diverso. */
function Schizzo({ children }: { children: ReactNode }) {
  return <div aria-hidden className="mt-2 w-full max-w-[17rem] rounded-xl border border-line bg-surface-2 p-2 text-[11px] leading-tight">{children}</div>;
}
const Tocca = ({ children }: { children: ReactNode }) => <span className="inline-block rounded border-2 border-brand bg-surface px-1.5 py-0.5 font-bold text-brand">{children}</span>;
const Campo = ({ etichetta, children, acceso }: { etichetta: string; children: ReactNode; acceso?: boolean }) => (
  <div className="mb-1"><div className="text-ink-muted">{etichetta}</div><div className={`truncate rounded border bg-surface px-1.5 py-1 ${acceso ? "border-2 border-brand font-bold text-brand" : "border-line"}`}>{children}</div></div>
);

function Passo({ n, titolo, fatto, children }: { n: number; titolo: string; fatto?: boolean; children: ReactNode }) {
  return (
    <li className="card flex gap-3 p-3" data-passo={n}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${fatto ? "bg-ok-soft text-ok" : "bg-brand text-white"}`}>{fatto ? "✓" : n}</span>
      <div className="min-w-0 flex-1"><h2 className="mb-1 text-base font-bold">{titolo}</h2>{children}</div>
    </li>
  );
}

export function Installa() {
  const [codice, setCodice] = useState("");
  const [browser, setBrowser] = useState<Browser | null>(null);
  const [guida, setGuida] = useState<Guida>("android");
  const [copiato, setCopiato] = useState<"no" | "si" | "a-mano">("no");
  const [prova, setProva] = useState<number | null>(null);

  useEffect(() => {
    setCodice(codiceSegnalibro(window.location.origin));
    const b = riconosci(navigator.userAgent, navigator.maxTouchPoints || 0);
    setBrowser(b); setGuida(b.guida);
    // il preferito, premuto su questa pagina, non fa letture: manda solo questo messaggio. Arriva dalla pagina stessa, non da un altro sito.
    const ascolta = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin || ev.source !== window) return;
      const m = ev.data as { tipo?: string; versione?: number } | null;
      if (m?.tipo !== PROVA_PREFERITO) return;
      document.documentElement.setAttribute("data-preferito", "ok");
      setProva(Number(m.versione) || 0);
    };
    window.addEventListener("message", ascolta);
    return () => { window.removeEventListener("message", ascolta); document.documentElement.removeAttribute("data-preferito"); };
  }, []);

  const copia = async () => {
    try { await navigator.clipboard.writeText(codice); setCopiato("si"); } catch { setCopiato("a-mano"); }
  };
  const android = guida === "android";

  return (
    <div className="text-sm" data-titolo-pulito>
      <p className="mb-3">
        Il telefono non lascia che un sito salvi un preferito da solo: lo deve fare chi lo usa, <b>una volta</b>. Qui sono tre passi e una prova.
        Dopo, ogni giorno: apri Amazon, {android ? <>scrivi <b>giro</b> nella barra dell&apos;indirizzo e tocca la riga con la stella</> : <>apri i segnalibri e tocca <b>{NOME_PREFERITO_TELEFONO}</b></>}.
      </p>

      {browser && !browser.telefono && <p className="mb-3 rounded-control border border-warn bg-warn-soft px-3 py-2">Questa pagina serve <b>sul telefono</b>: aprila da lì (Soldi → Amazon → Dati Amazon, oppure cerca «preferito»). Sul computer il preferito si trascina nella barra dei preferiti da Dati Amazon.</p>}
      {browser?.avviso && <p className="mb-3 rounded-control border border-warn bg-warn-soft px-3 py-2">{browser.avviso}</p>}

      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Che telefono hai">
        <span className="text-ink-muted">Guida per:</span>
        {(["android", "iphone"] as const).map((g) => (
          <button key={g} type="button" aria-pressed={guida === g} onClick={() => setGuida(g)} className={`rounded-full border px-3 py-1.5 text-sm ${guida === g ? "border-brand bg-brand font-semibold text-white" : "border-line bg-surface"}`}>{g === "android" ? "Android (Chrome)" : "iPhone (Safari)"}</button>
        ))}
      </div>

      {prova !== null && (
        <div className="mb-3 rounded-control border border-ok bg-ok-soft px-3 py-3" role="status" id="preferito-ok">
          <p className="mb-2 text-base font-bold text-ok">✓ Il preferito funziona: è salvato bene.</p>
          <p className="mb-2">Adesso apri Amazon, entra come sempre e premi il preferito nello stesso modo. Si apre il riquadro del sito: tocca «Collega al sito e parti» e lascia la scheda in primo piano fino a «Giro finito».</p>
          <a className="btn-primary" href={`${PORTALE}/performance`}>Apri logistics.amazon.it</a>
        </div>
      )}

      {android && (
        <details className="mb-3 rounded-control border border-line px-3 py-2">
          <summary className="cursor-pointer font-semibold">Usi Chrome anche sul computer? Forse non devi fare niente</summary>
          <p className="mt-2">Se sul computer e sul telefono Chrome ha lo stesso account Google, i preferiti passano da soli. Sul computer vai in Dati Amazon e trascina di nuovo il pulsante «★ FleetDSP – Giro portale» nella barra dei preferiti (così arriva la versione che sa lavorare sul telefono), poi qui salta al passo 4 e scrivi <b>FleetDSP</b> al posto di <b>giro</b>.</p>
        </details>
      )}

      <ol className="flex flex-col gap-3">
        <Passo n={1} titolo="Copia il preferito" fatto={copiato === "si"}>
          <button type="button" className="btn-primary" disabled={!codice} onClick={copia} id="copia-preferito">{copiato === "si" ? "Copiato ✓ (tocca per copiarlo di nuovo)" : "Copia il preferito"}</button>
          {copiato === "a-mano" && (
            <div className="mt-2">
              <p className="mb-1 text-danger">Il telefono non mi lascia copiare da solo. Tieni premuto nel riquadro qui sotto, «Seleziona tutto», poi «Copia».</p>
              <textarea readOnly value={codice} rows={3} className="w-full rounded border border-line bg-surface p-2 text-xs" onFocus={(e) => e.currentTarget.select()} />
            </div>
          )}
        </Passo>

        {android ? (
          <>
            <Passo n={2} titolo="Salva questa pagina tra i preferiti">
              <p>Tocca i tre puntini <b>⋮</b> in alto a destra, poi la <b>stella ☆</b> in cima al menu. In basso compare un avviso con <b>«Modifica»</b>: toccalo subito.</p>
              <p className="mt-1 text-ink-muted">Se l&apos;avviso è già sparito: di nuovo ⋮ e di nuovo la stella (ora è piena ★).</p>
              <Schizzo>
                <div className="mb-1 flex items-center gap-1"><span className="flex-1 truncate rounded-full border border-line bg-surface px-2 py-1">🔒 …/portale-amazon/telefono</span><Tocca>⋮</Tocca></div>
                <div className="mb-1 flex justify-end gap-2 rounded border border-line bg-surface px-2 py-1"><span>→</span><Tocca>☆</Tocca><span>⤓</span><span>ⓘ</span><span>↻</span></div>
                <div className="flex items-center justify-between rounded bg-neutral-800 px-2 py-1 text-white"><span>Aggiunto ai preferiti</span><span className="rounded border-2 border-white px-1.5 py-0.5 font-bold">Modifica</span></div>
              </Schizzo>
            </Passo>
            <Passo n={3} titolo="Incolla al posto dell'indirizzo">
              <p>Nel campo <b>URL</b> (l&apos;indirizzo): tieni premuto, <b>«Seleziona tutto»</b>, poi <b>«Incolla»</b>. Il nome lascialo com&apos;è: <b>{NOME_PREFERITO_TELEFONO}</b>. Poi torna indietro con la freccia <b>←</b> in alto: è salvato.</p>
              <Schizzo>
                <div className="mb-1 font-bold">← Modifica preferito</div>
                <Campo etichetta="Nome">{NOME_PREFERITO_TELEFONO}</Campo>
                <Campo etichetta="URL" acceso>javascript:(()=&gt;…</Campo>
              </Schizzo>
            </Passo>
            <Passo n={4} titolo="Prova: premi il preferito qui" fatto={prova !== null}>
              <p>Resta su questa pagina. Tocca la <b>barra dell&apos;indirizzo</b> in alto, scrivi <b>giro</b> e tocca la riga con la <b>stella ★</b> (sotto il nome c&apos;è scritto «javascript:…»). Non premere Invio.</p>
              <Schizzo>
                <div className="mb-1 truncate rounded-full border-2 border-brand bg-surface px-2 py-1 font-bold text-brand">giro</div>
                <div className="mb-1 flex items-center gap-2 rounded border-2 border-brand bg-surface px-2 py-1"><span className="text-brand">★</span><span className="min-w-0"><span className="block font-bold">{NOME_PREFERITO_TELEFONO}</span><span className="block truncate text-ink-muted">javascript:(()=&gt;…</span></span></div>
                <div className="flex items-center gap-2 px-2 py-1 text-ink-muted"><span>🔍</span><span>giro d&apos;italia</span></div>
              </Schizzo>
              <Esito prova={prova} />
            </Passo>
          </>
        ) : (
          <>
            <Passo n={2} titolo="Salva questa pagina tra i segnalibri">
              <p>Tocca <b>Condividi</b> (il quadrato con la freccia in su, in basso), scorri e tocca <b>«Aggiungi segnalibro»</b>, poi <b>«Salva»</b>.</p>
              <Schizzo>
                <div className="mb-1 flex justify-around rounded border border-line bg-surface px-2 py-1"><span>‹</span><span>›</span><Tocca>⬆︎ Condividi</Tocca><span>📖</span><span>⧉</span></div>
                <div className="rounded border-2 border-brand bg-surface px-2 py-1 font-bold text-brand">Aggiungi segnalibro</div>
              </Schizzo>
            </Passo>
            <Passo n={3} titolo="Incolla al posto dell'indirizzo">
              <p>Tocca l&apos;icona del <b>libro 📖</b>, poi <b>«Modifica»</b> in basso, poi <b>{NOME_PREFERITO_TELEFONO}</b>. Nella seconda riga (l&apos;indirizzo) cancella tutto, tieni premuto e <b>«Incolla»</b>. Poi <b>«Fine»</b>.</p>
              <Schizzo>
                <div className="mb-1 font-bold">Modifica segnalibro</div>
                <Campo etichetta="Titolo">{NOME_PREFERITO_TELEFONO}</Campo>
                <Campo etichetta="Indirizzo" acceso>javascript:(()=&gt;…</Campo>
              </Schizzo>
            </Passo>
            <Passo n={4} titolo="Prova: premi il preferito qui" fatto={prova !== null}>
              <p>Resta su questa pagina. Tocca l&apos;icona del <b>libro 📖</b> e poi <b>{NOME_PREFERITO_TELEFONO}</b>.</p>
              <Esito prova={prova} />
            </Passo>
          </>
        )}
      </ol>

      <details className="mt-3 rounded-control border border-line px-3 py-2">
        <summary className="cursor-pointer font-semibold">Non succede niente, o compare un avviso</summary>
        <ul className="mt-2 list-disc pl-5">
          <li><b>Compare «Apri prima logistics.amazon.it…»</b>: il preferito c&apos;è e parte, ma è una versione di prima (per esempio arrivata dal computer). Sul telefono serve quella di adesso: rifai i passi 1–3, oppure rifai il preferito sul computer.</li>
          <li><b>Si apre una ricerca su Google</b>: hai premuto Invio, o toccato una riga senza la stella. Torna qui e tocca proprio la riga con la stella.</li>
          <li><b>La riga con la stella non c&apos;è</b>: il preferito non è salvato, o nell&apos;indirizzo è rimasto quello di questa pagina. Rifai i passi 2 e 3: nel campo dell&apos;indirizzo deve esserci solo il testo incollato, che comincia con «javascript:».</li>
          <li><b>Non parte toccandolo dall&apos;elenco dei preferiti di Chrome</b>: è normale, su Android parte solo dalla barra dell&apos;indirizzo.</li>
        </ul>
      </details>

      <p className="mt-3 text-xs text-ink-muted">Il preferito fa solo letture sul portale con la tua sessione: password e codici di Amazon restano nel browser del telefono. Premuto su questa pagina non legge niente: dice solo che c&apos;è.</p>
    </div>
  );
}

function Esito({ prova }: { prova: number | null }) {
  return prova !== null
    ? <p className="mt-2 font-semibold text-ok" role="status">Fatto: il preferito ha risposto (versione {prova}).</p>
    : <p className="mt-2 text-ink-muted" role="status">Aspetto il preferito… questa riga diventa verde appena lo premi.</p>;
}
