"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { codiceSegnalibro, NOME_PREFERITO_TELEFONO, PORTALE, PROVA_PREFERITO } from "@/lib/portale-sync/giro";

/**
 * Il giro dal telefono, guidato (titolare 20/12/2026: «il processo deve essere guidato, e non andare avanti se non
 * eseguito»). Due percorsi, tutti e due a passi chiusi a chiave: il passo dopo si apre solo quando quello prima è fatto.
 * Dove il sito può verificarlo da sé lo verifica (app scaricata, app collegata, primo giro finito, preferito copiato,
 * prova del preferito); dove non può (i tocchi nei menu del telefono) chiede la conferma di chi sta facendo.
 */
type Guida = "android" | "iphone";
type Browser = { guida: Guida; avviso?: string; telefono: boolean };
export type InfoApp = { versione: number; nome: string; del: string } | null;
export type StatoApp = { scaricata: string | null; aperta: string | null; giro: string | null; aggiornamento?: boolean };

/** Quale guida mostrare: si legge dal browser, e si può cambiare a mano. */
function riconosci(ua: string, tocchi: number): Browser {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && tocchi > 1);
  if (ios) {
    if (/CriOS|FxiOS|EdgiOS/.test(ua)) return { guida: "iphone", telefono: true, avviso: "Stai usando un browser diverso da Safari. Su iPhone il preferito è più comodo con Safari (parte con un tocco dai segnalibri): apri questa pagina con Safari e fai lì anche il login ad Amazon." };
    return { guida: "iphone", telefono: true };
  }
  if (/Android/.test(ua)) return { guida: "android", telefono: true };
  return { guida: "android", telefono: false };
}

/** Disegno schematico dello schermo del telefono: fa vedere dove toccare. Non è una foto: i menu veri possono avere un aspetto un po' diverso. */
function Schizzo({ children }: { children: ReactNode }) {
  return <div aria-hidden className="mt-2 w-full max-w-[17rem] rounded-xl border border-line bg-surface-2 p-2 text-[11px] leading-tight">{children}</div>;
}
const Tocca = ({ children }: { children: ReactNode }) => <span className="inline-block rounded border-2 border-brand bg-surface px-1.5 py-0.5 font-bold text-brand">{children}</span>;
const Campo = ({ etichetta, children, acceso }: { etichetta: string; children: ReactNode; acceso?: boolean }) => (
  <div className="mb-1"><div className="text-ink-muted">{etichetta}</div><div className={`truncate rounded border bg-surface px-1.5 py-1 ${acceso ? "border-2 border-brand font-bold text-brand" : "border-line"}`}>{children}</div></div>
);

/**
 * Un passo del percorso. `fatto`: chiuso con la spunta (si può rivedere). `aperto`: è il passo da fare adesso.
 * Altrimenti è chiuso a chiave: si vede solo il titolo e quale passo va finito prima.
 */
function Passo({ n, titolo, fatto, aperto, esito, children }: { n: number; titolo: string; fatto: boolean; aperto: boolean; esito?: ReactNode; children: ReactNode }) {
  const [rivedi, setRivedi] = useState(false);
  const stato = fatto ? "fatto" : aperto ? "aperto" : "chiuso";
  return (
    <li className={`card flex gap-3 p-3 ${stato === "chiuso" ? "opacity-60" : ""}`} data-passo={n} data-stato={stato}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${fatto ? "bg-ok-soft text-ok" : aperto ? "bg-brand text-white" : "border border-line bg-surface-2 text-ink-muted"}`}>{fatto ? "✓" : n}</span>
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-bold">{titolo}</h3>
        {stato === "chiuso" && <p className="text-ink-muted">🔒 Si apre quando il passo {n - 1} è fatto.</p>}
        {fatto && <p className="text-ok" role="status">{esito ?? "Fatto."} <button type="button" className="ml-1 text-ink-muted underline" onClick={() => setRivedi((v) => !v)}>{rivedi ? "nascondi" : "rivedi"}</button></p>}
        {(aperto && !fatto || fatto && rivedi) && <div className="mt-1">{children}</div>}
      </div>
    </li>
  );
}
const Avanti = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => <button type="button" className="btn-primary mt-3" onClick={onClick}>{children}</button>;

/** Ricordo, solo su questo telefono, delle conferme date a mano: se non si può leggere si riparte dal passo. */
function useConferma(chiave: string): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(false);
  useEffect(() => { try { setV(window.localStorage.getItem(chiave) === "1"); } catch { /* si riparte dal passo */ } }, [chiave]);
  return [v, (x) => { setV(x); try { if (x) window.localStorage.setItem(chiave, "1"); else window.localStorage.removeItem(chiave); } catch { /* vale per questa visita */ } }];
}

/** Percorso con l'app Android: scarica, installa, apri, primo giro. Tre passi su quattro li verifica il sito. */
function PercorsoApp({ app, stato }: { app: NonNullable<InfoApp>; stato: StatoApp }) {
  const router = useRouter();
  const [installata, setInstallata] = useConferma(`fleet:app-giro-installata:${app.versione}`);
  const [controllo, setControllo] = useState(false);
  // quando si torna su questa pagina (dopo lo scaricamento, dopo l'app) lo stato si rilegge da solo
  useEffect(() => {
    const rileggi = () => { if (!document.hidden) router.refresh(); };
    document.addEventListener("visibilitychange", rileggi); window.addEventListener("focus", rileggi);
    return () => { document.removeEventListener("visibilitychange", rileggi); window.removeEventListener("focus", rileggi); };
  }, [router]);
  const controlla = () => { setControllo(true); router.refresh(); setTimeout(() => setControllo(false), 1500); };
  // se l'app di questa versione si è già collegata al sito, scaricata lo è di sicuro
  const aperta = !!stato.aperta, giro = !!stato.giro, scaricata = !!stato.scaricata || aperta;
  // dopo il tocco su «Scarica» il sito rilegge lo stato ogni 3 secondi, per mezzo minuto, finché vede lo scaricamento
  const [riletture, setRiletture] = useState(0);
  useEffect(() => {
    if (!riletture || scaricata) return;
    const t = setTimeout(() => { router.refresh(); setRiletture((n) => n - 1); }, 3000);
    return () => clearTimeout(t);
  }, [riletture, scaricata, router]);
  const p2 = installata || aperta;   // se l'app si è collegata, installata lo è di sicuro
  return (
    <section id="app-android" className="mb-4">
      <h2 className="mb-1 text-base font-bold">Con l&apos;app: apri e il giro parte</h2>
      <p className="mb-3">«FleetDSP Giro» è un&apos;app solo per questo: dentro c&apos;è la pagina di Amazon e, sopra, la finestra del sito. Niente preferiti e niente da scrivere.</p>
      {stato.aggiornamento && (
        <p className="mb-3 rounded-control border border-warn bg-warn-soft px-3 py-2" role="status" id="app-aggiornamento">
          <b>C&apos;è una versione nuova dell&apos;app ({app.nome || app.versione}).</b> Quella che hai funziona lo stesso. Per aggiornarla rifai i passi qui sotto: scaricala e installala <b>sopra</b> quella che hai. Non devi togliere niente e non devi rientrare in Amazon.
        </p>
      )}
      {giro && <p className="mb-3 rounded-control border border-ok bg-ok-soft px-3 py-2 font-semibold text-ok" role="status" id="app-fatta">✓ Tutto fatto. D&apos;ora in poi: apri l&apos;app «FleetDSP Giro» e il giro parte da solo.</p>}
      <ol className="flex flex-col gap-3">
        <Passo n={1} titolo="Scarica l'app" fatto={scaricata} aperto esito={stato.scaricata ? `Scaricata il ${stato.scaricata}.` : "Ce l'hai già: l'app si è collegata al sito."}>
          <a className="btn-primary" href="/portale-amazon/telefono/app" id="scarica-app" onClick={() => setRiletture(10)}>{scaricata ? "Scarica di nuovo" : "Scarica l'app per Android"}</a>
          <p className="mt-1 text-xs text-ink-muted">Versione {app.nome || app.versione} del {app.del}. Questo passo si chiude da solo quando il sito vede lo scaricamento.</p>
          {riletture > 0 && !scaricata && <p className="mt-1 text-ink-muted" role="status">Aspetto lo scaricamento…</p>}
        </Passo>
        <Passo n={2} titolo="Installala" fatto={p2} aperto={scaricata} esito={aperta ? "Installata: l'app si è collegata al sito." : "Hai confermato di averla installata."}>
          <p>Quando lo scaricamento è finito tocca <b>«Apri»</b> (o apri il file dalle notifiche). Il telefono avvisa che l&apos;app non viene dal Play Store: è normale, è la nostra e si scarica solo da questo sito.</p>
          <p className="mt-1">Se chiede il permesso di installare app da Chrome: tocca «Impostazioni», attiva <b>«Consenti da questa fonte»</b>, torna indietro e tocca <b>«Installa»</b>.</p>
          <Avanti onClick={() => setInstallata(true)}>L&apos;ho installata, avanti</Avanti>
        </Passo>
        <Passo n={3} titolo="Apri l'app ed entra" fatto={aperta} aperto={p2} esito={`L'app si è collegata al sito il ${stato.aperta}.`}>
          <p>Apri <b>«FleetDSP Giro»</b> dal telefono. Anche lì i passi sono guidati: prima entri in <b>Amazon</b> come sempre (password e codice si scrivono nella pagina di Amazon e restano nel telefono), poi, la prima volta, entri nel <b>sito</b>.</p>
          <p className="mt-2 text-ink-muted" role="status">In attesa dell&apos;app… questo passo diventa verde da solo quando l&apos;app si collega al sito.</p>
          <button type="button" className="btn-secondary mt-2" onClick={controlla}>{controllo ? "Controllo…" : "Controlla adesso"}</button>
          {!aperta && installata && <p className="mt-2 text-xs"><button type="button" className="underline" onClick={() => setInstallata(false)}>Non l&apos;ho ancora installata: torna al passo 2</button></p>}
        </Passo>
        <Passo n={4} titolo="Il primo giro" fatto={giro} aperto={aperta} esito={`Ultimo giro dall'app finito il ${stato.giro}.`}>
          <p>Nell&apos;app il giro parte da solo: lasciala aperta fino a <b>«Giro finito»</b>, poi «Chiudi».</p>
          <p className="mt-2 text-ink-muted" role="status">In attesa della fine del giro… questo passo diventa verde da solo.</p>
          <button type="button" className="btn-secondary mt-2" onClick={controlla}>{controllo ? "Controllo…" : "Controlla adesso"}</button>
        </Passo>
      </ol>
      <details className="mt-3 rounded-control border border-line px-3 py-2">
        <summary className="cursor-pointer font-semibold">Cosa fa e cosa non fa l&apos;app</summary>
        <ul className="mt-2 list-disc pl-5">
          <li>Fa le stesse letture del preferito, e solo quelle: lo stesso codice, chiuso dentro l&apos;app. Il sito non può fargli fare altro.</li>
          <li>Password, codici e accesso ad Amazon restano dentro l&apos;app, sul telefono: il sito non li vede.</li>
          <li>Non lavora da sola: il giro si fa solo con l&apos;app aperta e in primo piano.</li>
          <li>Non si aggiorna da sola: quando c&apos;è una versione nuova lo dicono questa pagina e l&apos;app a fine giro, e si riscarica da qui. Si installa sopra quella che hai, senza togliere niente.</li>
        </ul>
      </details>
    </section>
  );
}

/** Percorso con il preferito: copia, salva, incolla, prova. La prova la fa il preferito stesso: senza quella non si finisce. */
function PercorsoPreferito({ guida }: { guida: Guida }) {
  const [codice, setCodice] = useState("");
  const [copiato, setCopiato] = useState<"no" | "si" | "a-mano">("no");
  const [salvato, setSalvato] = useState(false);
  const [incollato, setIncollato] = useState(false);
  const [prova, setProva] = useState<number | null>(null);
  const android = guida === "android";

  useEffect(() => {
    setCodice(codiceSegnalibro(window.location.origin));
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
  // cambiando telefono i passi fatti a mano ripartono: i menu sono diversi
  useEffect(() => { setSalvato(false); setIncollato(false); }, [guida]);

  const copia = async () => { try { await navigator.clipboard.writeText(codice); setCopiato("si"); } catch { setCopiato("a-mano"); } };
  // la prova vale più di tutto: se il preferito risponde, i passi prima sono fatti per forza
  const riuscita = prova !== null;
  const p1 = copiato === "si" || riuscita, p2 = (p1 && salvato) || riuscita, p3 = (p2 && incollato) || riuscita;

  return (
    <div>
      <p className="mb-3">
        Il telefono non lascia che un sito salvi un preferito da solo: lo deve fare chi lo usa, <b>una volta</b>. Sono tre passi e una prova, uno alla volta.
        Dopo, ogni giorno: apri Amazon, {android ? <>scrivi <b>giro</b> nella barra dell&apos;indirizzo e tocca la riga con la stella</> : <>apri i segnalibri e tocca <b>{NOME_PREFERITO_TELEFONO}</b></>}.
      </p>
      {riuscita && (
        <div className="mb-3 rounded-control border border-ok bg-ok-soft px-3 py-3" role="status" id="preferito-ok">
          <p className="mb-2 text-base font-bold text-ok">✓ Il preferito funziona: è salvato bene.</p>
          <p className="mb-2">Adesso apri Amazon, entra come sempre e premi il preferito nello stesso modo. Si apre il riquadro del sito: tocca «Collega al sito e parti» e lascia la scheda in primo piano fino a «Giro finito».</p>
          <a className="btn-primary" href={`${PORTALE}/performance`}>Apri logistics.amazon.it</a>
        </div>
      )}
      {android && !riuscita && (
        <details className="mb-3 rounded-control border border-line px-3 py-2">
          <summary className="cursor-pointer font-semibold">Usi Chrome anche sul computer? Forse il preferito c&apos;è già</summary>
          <p className="mt-2">Se sul computer e sul telefono Chrome ha lo stesso account Google, i preferiti passano da soli. Sul computer vai in Dati Amazon e trascina di nuovo il pulsante «★ FleetDSP – Giro portale» nella barra dei preferiti (così arriva la versione che sa lavorare sul telefono). Poi qui vai alla prova e scrivi <b>FleetDSP</b> al posto di <b>giro</b>.</p>
          <button type="button" className="btn-secondary mt-2" onClick={() => { setCopiato("si"); setSalvato(true); setIncollato(true); }}>L&apos;ho rifatto sul computer: vai alla prova</button>
        </details>
      )}
      <ol className="flex flex-col gap-3">
        <Passo n={1} titolo="Copia il preferito" fatto={p1} aperto esito="Copiato.">
          <button type="button" className="btn-primary" disabled={!codice} onClick={copia} id="copia-preferito">{copiato === "si" ? "Copialo di nuovo" : "Copia il preferito"}</button>
          {copiato === "a-mano" && (
            <div className="mt-2">
              <p className="mb-1 text-danger">Il telefono non mi lascia copiare da solo. Tieni premuto nel riquadro qui sotto, «Seleziona tutto», poi «Copia».</p>
              <textarea readOnly value={codice} rows={3} className="w-full rounded border border-line bg-surface p-2 text-xs" onFocus={(e) => e.currentTarget.select()} />
              <Avanti onClick={() => setCopiato("si")}>L&apos;ho copiato, avanti</Avanti>
            </div>
          )}
        </Passo>

        {android ? (
          <>
            <Passo n={2} titolo="Salva questa pagina tra i preferiti" fatto={p2} aperto={p1} esito="Hai confermato di averla salvata.">
              <p>Tocca i tre puntini <b>⋮</b> in alto a destra, poi la <b>stella ☆</b> in cima al menu. In basso compare un avviso con <b>«Modifica»</b>: toccalo subito.</p>
              <p className="mt-1 text-ink-muted">Se l&apos;avviso è già sparito: di nuovo ⋮ e di nuovo la stella (ora è piena ★).</p>
              <Schizzo>
                <div className="mb-1 flex items-center gap-1"><span className="flex-1 truncate rounded-full border border-line bg-surface px-2 py-1">🔒 …/portale-amazon/telefono</span><Tocca>⋮</Tocca></div>
                <div className="mb-1 flex justify-end gap-2 rounded border border-line bg-surface px-2 py-1"><span>→</span><Tocca>☆</Tocca><span>⤓</span><span>ⓘ</span><span>↻</span></div>
                <div className="flex items-center justify-between rounded bg-neutral-800 px-2 py-1 text-white"><span>Aggiunto ai preferiti</span><span className="rounded border-2 border-white px-1.5 py-0.5 font-bold">Modifica</span></div>
              </Schizzo>
              <Avanti onClick={() => setSalvato(true)}>Sono nella schermata «Modifica», avanti</Avanti>
            </Passo>
            <Passo n={3} titolo="Incolla al posto dell'indirizzo" fatto={p3} aperto={p2} esito="Hai confermato di aver incollato.">
              <p>Nel campo <b>URL</b> (l&apos;indirizzo): tieni premuto, <b>«Seleziona tutto»</b>, poi <b>«Incolla»</b>. Il nome lascialo com&apos;è: <b>{NOME_PREFERITO_TELEFONO}</b>. Poi torna indietro con la freccia <b>←</b> in alto: è salvato.</p>
              <Schizzo>
                <div className="mb-1 font-bold">← Modifica preferito</div>
                <Campo etichetta="Nome">{NOME_PREFERITO_TELEFONO}</Campo>
                <Campo etichetta="URL" acceso>javascript:(()=&gt;…</Campo>
              </Schizzo>
              <Avanti onClick={() => setIncollato(true)}>Ho incollato e sono tornato qui, avanti</Avanti>
            </Passo>
            <Passo n={4} titolo="Prova: premi il preferito qui" fatto={riuscita} aperto={p3} esito={`Il preferito ha risposto (versione ${prova}).`}>
              <p>Resta su questa pagina. Tocca la <b>barra dell&apos;indirizzo</b> in alto, scrivi <b>giro</b> e tocca la riga con la <b>stella ★</b> (sotto il nome c&apos;è scritto «javascript:…»). Non premere Invio.</p>
              <Schizzo>
                <div className="mb-1 truncate rounded-full border-2 border-brand bg-surface px-2 py-1 font-bold text-brand">giro</div>
                <div className="mb-1 flex items-center gap-2 rounded border-2 border-brand bg-surface px-2 py-1"><span className="text-brand">★</span><span className="min-w-0"><span className="block font-bold">{NOME_PREFERITO_TELEFONO}</span><span className="block truncate text-ink-muted">javascript:(()=&gt;…</span></span></div>
                <div className="flex items-center gap-2 px-2 py-1 text-ink-muted"><span>🔍</span><span>giro d&apos;italia</span></div>
              </Schizzo>
              <Attesa />
            </Passo>
          </>
        ) : (
          <>
            <Passo n={2} titolo="Salva questa pagina tra i segnalibri" fatto={p2} aperto={p1} esito="Hai confermato di averla salvata.">
              <p>Tocca <b>Condividi</b> (il quadrato con la freccia in su, in basso), scorri e tocca <b>«Aggiungi segnalibro»</b>, poi <b>«Salva»</b>.</p>
              <Schizzo>
                <div className="mb-1 flex justify-around rounded border border-line bg-surface px-2 py-1"><span>‹</span><span>›</span><Tocca>⬆︎ Condividi</Tocca><span>📖</span><span>⧉</span></div>
                <div className="rounded border-2 border-brand bg-surface px-2 py-1 font-bold text-brand">Aggiungi segnalibro</div>
              </Schizzo>
              <Avanti onClick={() => setSalvato(true)}>L&apos;ho salvata, avanti</Avanti>
            </Passo>
            <Passo n={3} titolo="Incolla al posto dell'indirizzo" fatto={p3} aperto={p2} esito="Hai confermato di aver incollato.">
              <p>Tocca l&apos;icona del <b>libro 📖</b>, poi <b>«Modifica»</b> in basso, poi <b>{NOME_PREFERITO_TELEFONO}</b>. Nella seconda riga (l&apos;indirizzo) cancella tutto, tieni premuto e <b>«Incolla»</b>. Poi <b>«Fine»</b>.</p>
              <Schizzo>
                <div className="mb-1 font-bold">Modifica segnalibro</div>
                <Campo etichetta="Titolo">{NOME_PREFERITO_TELEFONO}</Campo>
                <Campo etichetta="Indirizzo" acceso>javascript:(()=&gt;…</Campo>
              </Schizzo>
              <Avanti onClick={() => setIncollato(true)}>Ho incollato, avanti</Avanti>
            </Passo>
            <Passo n={4} titolo="Prova: premi il preferito qui" fatto={riuscita} aperto={p3} esito={`Il preferito ha risposto (versione ${prova}).`}>
              <p>Resta su questa pagina. Tocca l&apos;icona del <b>libro 📖</b> e poi <b>{NOME_PREFERITO_TELEFONO}</b>.</p>
              <Attesa />
            </Passo>
          </>
        )}
      </ol>

      <details className="mt-3 rounded-control border border-line px-3 py-2">
        <summary className="cursor-pointer font-semibold">Alla prova non succede niente, o compare un avviso</summary>
        <ul className="mt-2 list-disc pl-5">
          <li><b>Compare «Apri prima logistics.amazon.it…»</b>: il preferito c&apos;è e parte, ma è una versione di prima (per esempio arrivata dal computer). Sul telefono serve quella di adesso: rifai i passi 1–3, oppure rifai il preferito sul computer.</li>
          <li><b>Si apre una ricerca su Google</b>: hai premuto Invio, o toccato una riga senza la stella. Torna qui e tocca proprio la riga con la stella.</li>
          <li><b>La riga con la stella non c&apos;è</b>: il preferito non è salvato, o nell&apos;indirizzo è rimasto quello di questa pagina. Rifai i passi 2 e 3: nel campo dell&apos;indirizzo deve esserci solo il testo incollato, che comincia con «javascript:».</li>
          <li><b>Non parte toccandolo dall&apos;elenco dei preferiti di Chrome</b>: è normale, su Android parte solo dalla barra dell&apos;indirizzo.</li>
        </ul>
        {(salvato || incollato) && !riuscita && <button type="button" className="btn-secondary mt-2" onClick={() => { setSalvato(false); setIncollato(false); }}>Rifaccio i passi 2 e 3</button>}
      </details>
      <p className="mt-3 text-xs text-ink-muted">Il preferito fa solo letture sul portale con la tua sessione: password e codici di Amazon restano nel browser del telefono. Premuto su questa pagina non legge niente: dice solo che c&apos;è.</p>
    </div>
  );
}

const Attesa = () => <p className="mt-2 text-ink-muted" role="status">Aspetto il preferito… questo passo si chiude solo quando il preferito risponde davvero: non c&apos;è un pulsante per saltarlo.</p>;

export function Installa({ app, stato }: { app: InfoApp; stato: StatoApp }) {
  const [browser, setBrowser] = useState<Browser | null>(null);
  const [guida, setGuida] = useState<Guida>("android");
  // su Android si parte dall'app; il preferito resta, chiuso, per chi non vuole installare niente
  const [conPreferito, setConPreferito] = useState(false);
  useEffect(() => { const b = riconosci(navigator.userAgent, navigator.maxTouchPoints || 0); setBrowser(b); setGuida(b.guida); }, []);
  const android = guida === "android";
  const conApp = android && !!app;

  return (
    <div className="text-sm" data-titolo-pulito>
      {browser && !browser.telefono && <p className="mb-3 rounded-control border border-warn bg-warn-soft px-3 py-2">Questa pagina serve <b>sul telefono</b>: aprila da lì (Soldi → Amazon → Dati Amazon, oppure cerca «telefono»). Sul computer il preferito si trascina nella barra dei preferiti da Dati Amazon.</p>}
      {browser?.avviso && <p className="mb-3 rounded-control border border-warn bg-warn-soft px-3 py-2">{browser.avviso}</p>}
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Che telefono hai">
        <span className="text-ink-muted">Guida per:</span>
        {(["android", "iphone"] as const).map((g) => (
          <button key={g} type="button" aria-pressed={guida === g} onClick={() => setGuida(g)} className={`rounded-full border px-3 py-1.5 text-sm ${guida === g ? "border-brand bg-brand font-semibold text-white" : "border-line bg-surface"}`}>{g === "android" ? "Android" : "iPhone (Safari)"}</button>
        ))}
      </div>

      {conApp && <PercorsoApp app={app!} stato={stato} />}
      {android && !app && <p className="mb-3 rounded-control border border-line px-3 py-2 text-ink-muted" id="app-android">L&apos;app per Android non è ancora stata caricata nel sito: per ora c&apos;è il preferito.</p>}

      {conApp ? (
        <section className="mt-4 rounded-control border border-line px-3 py-2" id="senza-app">
          <button type="button" className="w-full cursor-pointer text-left font-semibold" aria-expanded={conPreferito} onClick={() => setConPreferito((v) => !v)}>{conPreferito ? "▼" : "▶"} Senza app: con il preferito (Chrome)</button>
          {conPreferito && <div className="mt-3"><PercorsoPreferito guida={guida} /></div>}
        </section>
      ) : (
        <section id="senza-app">
          <h2 className="mb-2 text-base font-bold">{android ? "Con il preferito (Chrome)" : "Con il preferito"}</h2>
          {!android && <p className="mb-2 text-ink-muted">Per iPhone l&apos;app non c&apos;è: si usa il preferito.</p>}
          <PercorsoPreferito guida={guida} />
        </section>
      )}
    </div>
  );
}
