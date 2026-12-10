"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NOME_STATO, VITE, energia, energiaResta, festivo, fineGiro, inizioTimer, statoDi, tempoChe, timerNonPartito, type Gattino as G, type Pasto, type Stato } from "@/domain/telefoni/gattino";
import { apriIncarico, battezzaGattino, rianimaGattino } from "./actions";
import { fusa, miagola } from "./suoni";

type Data = string;
export type GattinoProps = {
  g: Omit<G, "ultimoPasto" | "pausaDal" | "avvisoFameIl"> & {
    ultimoPasto: Data; pausaDal: Data | null; avvisoFameIl: Data | null; scadenza: Data; prova: boolean; scadenzaGiro: string;
    incarico: { id: string; titolo: string; testo: string } | null;
    corso: { lette: number; totale: number; prima: string };
  };
  /** nome di battesimo di chi lo ha, per ringraziare */
  utente: string;
};

const IMG = {
  onboarding: "/gattino/onboarding.webp", felice: "/gattino/felice.webp", mangia: "/gattino/mangia.webp", fame: "/gattino/fame.webp",
  critico: "/gattino/critico.webp", fantasma: "/gattino/fantasma.webp", vittoria: "/gattino/vittoria.webp", riposo: "/gattino/riposo.webp",
};
const leggi = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const scrivi = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* niente */ } };
const it = (d: Date | string) => (typeof d === "string" ? d.slice(0, 10).split("-").reverse().join("/") : d.toLocaleDateString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit" }));
const CAREZZE = ["Frrr… grazie {u}! 😽", "Dai che finiamo tutte le 8 sedi! 💪", "Ancora una grattatina? 😺", "Prrr… che bello lavorare con te 💛", "Mi piace quando aggiorni il censimento! 🐾"];
const ATTERRAGGI = ["Atterraggio perfetto! 😼", "Miao! Che volo! 🐾", "Sempre sulle zampe 😺", "Ehi, piano! 🙀"];
const FUSA = ["Prrr… 😺", "Ogni settimana un file nuovo e io resto felice 💛", "Le sedi hanno aggiornato SharePoint? Io aspetto qui", "Doppio clic su di me per vedere la mia energia 🔋"];

type Onboarding = "incarico" | "testo" | "nome" | "regole" | null;
type Gesto = "respira" | "guarda" | "stiracchia" | "saltella" | "saluta" | "dorme";

/**
 * Il gattino del censimento SIM (regole in src/domain/telefoni/gattino.ts). Consegna l'incarico, si fa battezzare,
 * spiega le regole e accompagna nel corso; poi passeggia in basso e mangia quando arriva un aggiornamento (evento
 * "gattino:pasto" dalla pagina del censimento). Clic = carezza, doppio clic = energia e tempi, trascinalo dove vuoi.
 * Il contenitore non prende i clic: solo il gattino e i suoi fumetti.
 */
export function Gattino({ g: gp, utente }: GattinoProps) {
  const router = useRouter();
  const pathname = usePathname();
  const g: G = { ...gp, ultimoPasto: new Date(gp.ultimoPasto), pausaDal: gp.pausaDal ? new Date(gp.pausaDal) : null, avvisoFameIl: gp.avvisoFameIl ? new Date(gp.avvisoFameIl) : null };
  const [ora, setOra] = useState(() => new Date());
  const stato: Stato = statoDi(g, ora);
  const chiave = `gattino-${gp.giro}`;
  const n = g.nome ?? "il gattino";

  const [onb, setOnb] = useState<Onboarding>(null);
  const [regoleDa, setRegoleDa] = useState<"battesimo" | "aiuto">("battesimo");
  const [popover, setPopover] = useState(false);
  const [pasto, setPasto] = useState<Pasto | null>(null);
  const [frase, setFrase] = useState<string | null>(null);
  const [cuori, setCuori] = useState(0);
  const [nascosto, setNascosto] = useState(false);
  const [festa, setFesta] = useState(false);
  const [addio, setAddio] = useState(false);
  const [corsoFesta, setCorsoFesta] = useState(false);
  const [audio, setAudio] = useState(false);
  // fisica come il pupazzo di neve: in aria (trascinato o mentre cade) non passeggia
  const [inAria, setInAria] = useState(false);
  const [atterrato, setAtterrato] = useState(0);
  const pista = useRef<HTMLDivElement>(null);
  const fis = useRef({ alza: 0, v: 0, vx: 0, raf: 0, rimbalzato: false, presoDa: 0, px: 0 });
  const [lato, setLato] = useState<{ destra: boolean; sotto: boolean; tel: React.CSSProperties | null }>({ destra: true, sotto: false, tel: null });
  const [nome, setNome] = useState("");
  const [err, setErr] = useState("");
  const [attesa, parti] = useTransition();
  const io = useRef<HTMLDivElement>(null);
  const tocco = useRef<{ x: number; y: number; dx: number; dy: number; trascina: boolean; lungo: boolean } | null>(null);
  const premuto = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clic = useRef<ReturnType<typeof setTimeout> | null>(null);
  // passeggiata sul bordo in basso: tratti di 2–4 secondi e pause di 4–8 (verso = 1 a destra, -1 a sinistra)
  // motore della passeggiata (docs/ux-guida/PROMPT_gattino_animazione.md): posizione e passo scritti a ogni fotogramma sugli elementi
  const [inCammino, setInCammino] = useState(false);
  const [gesto, setGesto] = useState<Gesto>("respira");
  const [verso, setVerso] = useState<1 | -1>(-1);
  const corpoPasso = useRef<HTMLSpanElement>(null);
  const ombra = useRef<HTMLSpanElement>(null);
  const xRef = useRef<number | null>(null);

  // il tempo passa
  useEffect(() => { const t = setInterval(() => setOra(new Date()), 30_000); return () => clearInterval(t); }, []);
  // cosa ricordare tra una pagina e l'altra: posizione, audio, regole lette, nascosto, feste viste
  useEffect(() => {
    scrivi(`${chiave}-pos`, null); // la posizione trascinata non si tiene più: ricade sempre giù
    setAudio(leggi("gattino-audio") === "1");
  }, [chiave]);
  useEffect(() => {
    // le regole compaiono da sole solo subito dopo il nome (su un altro telefono non si ripetono: c'è il «?»)
    if (stato === "SENZA_NOME") setOnb((o) => o ?? (gp.incarico ? "incarico" : "nome"));
  }, [stato, gp.incarico]);
  useEffect(() => { setNascosto(leggi(`${chiave}-nascosto`) === "1" && (stato === "FELICE" || stato === "ADOTTATO" || stato === "PAUSA")); }, [chiave, stato]);
  useEffect(() => { if (stato === "ADOTTATO" && !leggi(`${chiave}-festa`)) setFesta(true); }, [chiave, stato]);
  useEffect(() => { setAddio(stato === "ADDIO" && !leggi(`${chiave}-addio`)); }, [chiave, stato]);
  useEffect(() => { if (gp.corso.totale > 0 && gp.corso.lette >= gp.corso.totale && !leggi(`${chiave}-corso`)) setCorsoFesta(true); }, [chiave, gp.corso.lette, gp.corso.totale]);

  // il pasto arriva dalla pagina del censimento (file caricato o passo su un numero)
  useEffect(() => {
    const su = (e: Event) => {
      const p = (e as CustomEvent<Pasto>).detail;
      setPasto(p); setNascosto(false); setPopover(false);
      if (p.mangiato) setTimeout(() => setCuori((c) => c + 1), 300);
      if (p.mangiato && leggi("gattino-audio") === "1") void fusa();
    };
    window.addEventListener("gattino:pasto", su);
    return () => window.removeEventListener("gattino:pasto", su);
  }, []);
  useEffect(() => { if (!pasto) return; const t = setTimeout(() => setPasto(null), 9000); return () => clearTimeout(t); }, [pasto]);
  useEffect(() => { if (!frase) return; const t = setTimeout(() => setFrase(null), 5000); return () => clearTimeout(t); }, [frase]);
  useEffect(() => { if (!cuori) return; const t = setTimeout(() => setCuori(0), 1600); return () => clearTimeout(t); }, [cuori]);

  // quando è felice ogni tanto dice qualcosa (di rado: le frasi fermano la passeggiata)
  const tranquillo = (stato === "FELICE" || stato === "ADOTTATO") && !onb && !popover && !pasto && !festa && !corsoFesta;
  useEffect(() => {
    if (!tranquillo) return;
    let k = 0;
    const t = setInterval(() => { k++; if (k % 2 === 0) setFrase(FUSA[(k >> 1) % FUSA.length]); }, 45_000);
    return () => clearInterval(t);
  }, [tranquillo]);

  const nelCorsoAttivo = (pathname?.startsWith("/corsi/censimento-sim") ?? false) && gp.corso.lette < gp.corso.totale;
  const puoVagare = tranquillo && !inAria && !frase && !nelCorsoAttivo;
  useLayoutEffect(() => {
    const el = io.current;
    if (!puoVagare || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) { setInCammino(false); return; }
    if (xRef.current !== null) el.style.left = `${xRef.current}px`;
    let raf = 0, t: ReturnType<typeof setTimeout> | undefined, ultimo: Gesto = "respira", fermo = false;
    const larg = () => el.getBoundingClientRect().width || 90;
    const passo = (bob: number, rot: number, sx: number, sy: number) => {
      if (corpoPasso.current) corpoPasso.current.style.transform = `translateY(${-bob}px) rotate(${rot}deg) scale(${sx}, ${sy})`;
      if (ombra.current) ombra.current.style.transform = `scale(${1 - bob / 18})`;
    };
    // un tratto di cammino: anticipazione, accelerazione, passo legato alla distanza, frenata
    const cammina = () => {
      if (fermo) return;
      const max = innerWidth - larg() - 8, da = el.getBoundingClientRect().left;
      let v: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      if (da > max - 120) v = -1; else if (da < 120) v = 1;
      const durata = 2000 + Math.random() * 2000, a = Math.max(8, Math.min(max, da + v * (durata / 1000) * (70 + Math.random() * 20)));
      setVerso(v); setGesto("respira"); setInCammino(true);
      const t0 = performance.now() + 220; // girarsi e abbassarsi prima di partire
      const giro = (now: number) => {
        if (fermo) return;
        if (now < t0) { const k = (t0 - now) / 220; passo(0, 0, 1 + 0.03 * (1 - k), 1 - 0.05 * (1 - k)); raf = requestAnimationFrame(giro); return; }
        const p = Math.min(1, (now - t0) / durata), e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
        const x = da + (a - da) * e;
        el.style.left = `${x}px`; xRef.current = x;
        const fase = (Math.abs(x - da) / 26) * Math.PI, s1 = Math.abs(Math.sin(fase));
        passo(s1 * 4.5, Math.sin(fase) * 3, 1 + 0.03 * (1 - s1), 1 - 0.035 * (1 - s1));
        if (p < 1) { raf = requestAnimationFrame(giro); return; }
        passo(0, 0, 1, 1); setInCammino(false); pausa();
      };
      raf = requestAnimationFrame(giro);
    };
    // la pausa: un gesto a caso, mai lo stesso di fila
    const pausa = () => {
      const scelte: Gesto[] = ["respira", "guarda", "stiracchia", "saltella", "saluta", "respira", "guarda", "dorme"];
      let g1: Gesto; do g1 = scelte[Math.floor(Math.random() * scelte.length)]; while (g1 === ultimo);
      ultimo = g1; setGesto(g1);
      const durata = g1 === "dorme" ? 9000 : 4000 + Math.random() * 4000;
      if (g1 === "guarda") { setTimeout(() => !fermo && setVerso((x) => (x === 1 ? -1 : 1)), 1200); setTimeout(() => !fermo && setVerso((x) => (x === 1 ? -1 : 1)), 2600); }
      t = setTimeout(cammina, durata);
    };
    t = setTimeout(cammina, 800 + Math.random() * 800);
    return () => { fermo = true; cancelAnimationFrame(raf); if (t) clearTimeout(t); passo(0, 0, 1, 1); setInCammino(false); };
  }, [puoVagare]);

  // al centro (benvenuto, regole, feste) o trascinato: via la posizione scritta dalla passeggiata
  const centroRef = useRef(false);
  useLayoutEffect(() => { if (centroRef.current && io.current && !inAria) { io.current.style.left = ""; io.current.style.bottom = ""; fis.current.alza = 0; xRef.current = null; } });

  // ── la caduta: gravità come il pupazzo, un piccolo rimbalzo, schiacciato all'atterraggio ──
  const scrivePosto = () => {
    const el = io.current, f = fis.current;
    if (!el) return;
    el.style.bottom = f.alza > 0 ? `${f.alza}px` : "";
    if (corpoPasso.current) corpoPasso.current.style.transform = inAriaRef.current ? `rotate(${Math.max(-28, Math.min(28, -f.vx * 1.6))}deg)` : "";
  };
  const inAriaRef = useRef(false);
  const cadi = () => {
    const f = fis.current, el = io.current;
    if (!el || f.raf) return;
    inAriaRef.current = true; setInAria(true); f.rimbalzato = false;
    let prima = performance.now();
    const passo = (ora2: number) => {
      const dt = Math.min(3, (ora2 - prima) / 16.7); prima = ora2;
      f.v += 0.7 * dt; f.alza -= f.v * dt;
      if (f.vx) {
        const w = el.getBoundingClientRect().width || 90;
        let x = (xRef.current ?? el.getBoundingClientRect().left) + f.vx * dt;
        if (x < 4 || x > innerWidth - w - 4) { x = Math.max(4, Math.min(innerWidth - w - 4, x)); f.vx *= -0.5; }
        xRef.current = x; el.style.left = `${x}px`; f.vx *= 0.97;
      }
      if (f.alza <= 0) {
        f.alza = 0;
        if (!f.rimbalzato && f.v > 13) { f.v = -f.v * 0.28; f.rimbalzato = true; }
        else {
          f.v = 0; f.vx = 0; f.raf = 0; inAriaRef.current = false; scrivePosto();
          setInAria(false); setAtterrato((a) => a + 1);
          return;
        }
      }
      scrivePosto();
      f.raf = requestAnimationFrame(passo);
    };
    f.raf = requestAnimationFrame(passo);
  };
  // scorrendo la pagina in giù il gattino resta attaccato alla pagina e poi ricade sul fondo visibile; in su il fondo lo spinge
  useEffect(() => {
    let y0 = scrollY;
    const su = () => {
      const d = scrollY - y0; y0 = scrollY;
      const f = fis.current, el = io.current;
      if (!el || !d || centroRef.current || tocco.current?.trascina || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (d > 0) { f.alza = Math.min(f.alza + d, Math.max(0, innerHeight - 220)); f.v = Math.min(f.v, 0); }
      else f.alza = Math.max(0, f.alza + d);
      scrivePosto();
      if (f.alza > 0) cadi();
    };
    addEventListener("scroll", su, { passive: true });
    return () => { removeEventListener("scroll", su); cancelAnimationFrame(fis.current.raf); fis.current.raf = 0; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // atterrato: una frase ogni tanto (non a ogni scroll)
  useEffect(() => {
    if (!atterrato) return;
    if (audio) void miagola();
    if (Math.random() < 0.35) setFrase(ATTERRAGGI[Math.floor(Math.random() * ATTERRAGGI.length)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atterrato]);

  // il fumetto si apre dal lato dove c'è spazio
  const haFumetto = !!(popover || onb || pasto || frase || festa || addio || corsoFesta || stato === "MORTO" || stato === "AFFAMATO" || stato === "CRITICO");
  useLayoutEffect(() => {
    const r = io.current?.getBoundingClientRect();
    if (!r) return;
    // sul telefono i fumetti sono larghi quanto lo schermo (12 px di margine), sopra o sotto il gattino
    const tel: React.CSSProperties | null = innerWidth < 640
      ? { position: "fixed", left: 12, right: 12, width: "auto", maxWidth: 384, margin: "0 auto", transform: "none", ...(r.top > innerHeight * 0.45 ? { bottom: innerHeight - r.top + 8, top: "auto" } : { top: r.bottom + 8, bottom: "auto" }) }
      : null;
    setLato({ destra: r.left + r.width / 2 > innerWidth / 2, sotto: r.top < 300, tel });
  }, [haFumetto, popover, onb, inAria]);

  if (stato === "ADDIO" && !addio) return null;
  const resta = energiaResta(g, ora);
  const vite = Math.max(0, VITE - g.rianimazioni);
  const pct = Math.round(energia(g, ora) * 100);
  const luglio = gp.scadenzaGiro.slice(5, 7) === "07";
  const giorniFine = Math.max(0, Math.ceil((fineGiro(g.giro).valueOf() - ora.valueOf()) / 864e5));
  const avanz = g.avanzamento === null ? null : Math.round(g.avanzamento * 100);
  const nelCorso = pathname?.startsWith("/corsi/censimento-sim") ?? false;

  if (nascosto) {
    return (
      <button type="button" className="gattino-badge" onClick={() => { scrivi(`${chiave}-nascosto`, null); setNascosto(false); }} aria-label={`Mostra ${n}`} title={`Mostra ${n}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={IMG.felice} alt="" width={40} height={40} />
      </button>
    );
  }

  // carezza (clic), energia (doppio clic), trascinamento
  const carezza = () => {
    setCuori((c) => c + 1);
    const affamato = stato === "AFFAMATO" || stato === "CRITICO";
    setFrase(stato === "PAUSA" ? "Zzz… oggi riposo, timer fermo 😴" : affamato ? "Le coccole sono belle, ma ho fame… 😿" : CAREZZE[Math.floor(Math.random() * CAREZZE.length)].replace("{u}", utente));
    if (audio) void (affamato ? miagola() : fusa());
  };
  const giu = (e: React.PointerEvent) => {
    const r = io.current!.getBoundingClientRect();
    tocco.current = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, trascina: false, lungo: false };
    fis.current.px = e.clientX; fis.current.vx = 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    // pressione lunga (mezzo secondo, senza muoversi): energia e tempi, come il doppio clic
    if (premuto.current) clearTimeout(premuto.current);
    premuto.current = setTimeout(() => { const t = tocco.current; if (t && !t.trascina) { t.lungo = true; setPopover(true); navigator.vibrate?.(15); } }, 500);
  };
  const muovi = (e: React.PointerEvent) => {
    const t = tocco.current;
    if (!t) return;
    if (!t.trascina && !t.lungo && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 6) { t.trascina = true; if (premuto.current) clearTimeout(premuto.current); }
    if (t.trascina) {
      const el = io.current, f = fis.current, fondo = pista.current?.getBoundingClientRect().top ?? innerHeight;
      if (!el) return;
      if (!inAriaRef.current) { inAriaRef.current = true; setInAria(true); cancelAnimationFrame(f.raf); f.raf = 0; }
      const r = el.getBoundingClientRect();
      const x = Math.max(0, Math.min(innerWidth - r.width, e.clientX - t.dx));
      // velocità orizzontale per dondolare e per il lancio
      f.vx = f.vx * 0.6 + (e.clientX - f.px) * 0.4; f.px = e.clientX;
      f.alza = Math.max(0, Math.min(fondo - 20, fondo - (e.clientY - t.dy + r.height)));
      f.v = 0; xRef.current = x; el.style.left = `${x}px`; scrivePosto();
    }
  };
  const su = () => {
    const t = tocco.current;
    tocco.current = null;
    if (premuto.current) { clearTimeout(premuto.current); premuto.current = null; }
    if (!t || t.lungo) return;
    if (t.trascina) {
      // lasciato: cade giù con la gravità, anche con un po' di slancio laterale
      const f = fis.current; f.vx = Math.max(-18, Math.min(18, f.vx)) / 2;
      if (f.alza > 0) cadi(); else { inAriaRef.current = false; setInAria(false); scrivePosto(); }
      return;
    }
    if (clic.current) { clearTimeout(clic.current); clic.current = null; setPopover((x) => !x); return; }
    clic.current = setTimeout(() => { clic.current = null; carezza(); }, 260);
  };

  // immagine e fumetto di adesso (in ordine di importanza)
  let img = IMG.felice, cammina = false, centro = false;
  let fumetto: React.ReactNode = null, grande = false;
  const finisci = (x: () => Promise<void>) => parti(async () => { try { setErr(""); await x(); router.refresh(); } catch (e) { setErr((e as Error).message); } });

  if (onb === "incarico" && gp.incarico) {
    img = IMG.onboarding; centro = true; grande = true;
    fumetto = (
      <span className="flex flex-col gap-2">
        <span>✉️ Miao {utente}! Ho una missione speciale per te: è arrivato il momento del <b>Censimento delle SIM aziendali</b> (8 sedi, circa 1.000 numeri)!</span>
        <button type="button" className="btn-primary text-sm" onClick={() => setOnb("testo")}>Apri incarico 🐾</button>
      </span>
    );
  } else if (onb === "testo" && gp.incarico) {
    img = IMG.onboarding; centro = true; grande = true;
    fumetto = (
      <span className="flex flex-col gap-2">
        <b>{gp.incarico.titolo}</b>
        <span className="max-h-48 overflow-y-auto whitespace-pre-line text-[13px]">{gp.incarico.testo}</span>
        <button type="button" className="btn-primary text-sm" disabled={attesa} onClick={() => finisci(async () => { await apriIncarico(gp.incarico!.id); setOnb(stato === "SENZA_NOME" ? "nome" : "regole"); })}>Ho letto, avanti 🐾</button>
      </span>
    );
  } else if (stato === "SENZA_NOME") {
    img = IMG.onboarding; centro = true; grande = true;
    fumetto = (
      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); finisci(async () => { await battezzaGattino(nome); setOnb("regole"); setRegoleDa("battesimo"); }); }}>
        <span>Prima di iniziare: sarò il tuo aiutante per tutta la durata della missione, ma non ho ancora un nome. Come mi vuoi chiamare? 🐾</span>
        <span className="flex gap-2">
          <input className="input h-9 min-w-0 flex-1 text-sm" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={24} placeholder="Il mio nome…" aria-label="Nome del gattino" autoFocus />
          <button className="btn-primary h-9 whitespace-nowrap text-sm" disabled={attesa || !nome.trim()}>Battezzami!</button>
        </span>
        {err && <span className="text-xs text-danger">{err}</span>}
      </form>
    );
  } else if (onb === "regole") {
    img = IMG.felice; centro = true; grande = true;
    fumetto = (
      <Regole n={n} giro={g.giro} scadenzaGiro={gp.scadenzaGiro} benvenuto={regoleDa === "battesimo"}>
        {regoleDa === "battesimo" ? (
          <span className="flex flex-col gap-1">
            <button type="button" className="btn-primary text-sm" onClick={() => { scrivi(`${chiave}-regole`, "1"); setOnb(null); router.push(gp.corso.prima); }}>Fammi vedere come funziona (Vai al Corso) 🎓</button>
            <button type="button" className="text-xs text-ink-muted underline" onClick={() => { scrivi(`${chiave}-regole`, "1"); setOnb(null); }}>Ho già capito, inizio subito</button>
          </span>
        ) : <button type="button" className="btn-secondary text-sm" onClick={() => { scrivi(`${chiave}-regole`, "1"); setOnb(null); }}>Ho capito 🐾</button>}
      </Regole>
    );
  } else if (stato === "MORTO") {
    img = IMG.fantasma; centro = true;
    fumetto = (
      <span className="flex flex-col gap-2">
        <span>{n} è morto di fame 💔 È finita l&apos;energia senza un aggiornamento del censimento.</span>
        <button type="button" className="btn-primary text-sm" disabled={attesa} onClick={() => finisci(async () => { await rianimaGattino(); if (audio) void miagola(); })}>
          🧪 Dai una pozioncina a {n} ({vite}/{VITE} {vite === 1 ? "vita rimasta" : "vite rimaste"})
        </button>
        <span className="text-xs opacity-80">Rianimato avrà 24 ore: subito dopo carica un file con qualche novità.{vite === 1 ? " È l'ultima vita: alla prossima se ne va per sempre." : ""}</span>
      </span>
    );
  } else if (stato === "ADDIO") {
    img = IMG.fantasma; centro = true;
    fumetto = (
      <span className="flex flex-col gap-2">
        <span>{ora >= fineGiro(g.giro) ? <>Il giro è finito e il censimento non è completo… 🕊️ Addio per sempre. Ti voglio bene lo stesso.</> : <>Addio per sempre… 🕊️ Le SIM non sono state aggiornate in tempo. Ti voglio bene lo stesso.</>}</span>
        <button type="button" className="btn-secondary text-sm" onClick={() => { scrivi(`${chiave}-addio`, "1"); setAddio(false); }}>Ciao {n}</button>
      </span>
    );
  } else if (stato === "ADOTTATO" && festa) {
    img = IMG.vittoria; centro = true;
    fumetto = (
      <span className="flex flex-col gap-2">
        <span>Ce l&apos;abbiamo fatta, {utente}! 🎉 Censimento completo: sono tuo per sempre e non devi più caricare file fino al prossimo giro.</span>
        <button type="button" className="btn-primary text-sm" onClick={() => { scrivi(`${chiave}-festa`, "1"); setFesta(false); }}>Evviva!</button>
      </span>
    );
  } else if (pasto) {
    img = pasto.mangiato ? IMG.mangia : IMG.fame;
    fumetto = pasto.motivo === "MANGIATO" ? (pasto.da === "lavoro" ? <>{n} ha apprezzato il tuo lavoro sulle SIM! Energia ricaricata al 100% 🐾</> : <>Gnam! Grazie {utente}! 😻 {pasto.aggiornamenti} {pasto.aggiornamenti === 1 ? "aggiornamento nuovo" : "aggiornamenti nuovi"}: energia al 100% per altri 7 giorni.</>)
      : pasto.motivo === "NIENTE_DI_NUOVO" ? <>Miao! Questo file è identico all&apos;ultimo, non ci sono nuovi aggiornamenti dalle sedi da mangiare! 😿</>
      : pasto.motivo === "ADOTTATO" ? <>Grazie {utente}! Ormai sono adottato, ma una crocchetta fa sempre piacere 😺</>
      : <>Prima rianimami, poi dammi il file! 👻</>;
  } else if (corsoFesta) {
    img = IMG.vittoria; centro = true;
    fumetto = (
      <span className="flex flex-col gap-2">
        <span>Bravissima {utente}, corso completato! 🎓 Ora scarica il file Excel del censimento e condividilo su SharePoint con i referenti delle 8 sedi. Io ti aspetto qui!</span>
        <Link href="/telefoni/censimento" className="btn-primary text-center text-sm" onClick={() => { scrivi(`${chiave}-corso`, "1"); setCorsoFesta(false); }}>Vai al Censimento SIM</Link>
      </span>
    );
  } else if (stato === "CRITICO") {
    img = IMG.critico;
    fumetto = <>Sto male… 😵 Se entro {tempoChe(resta)} non arriva un aggiornamento, muoio di fame. <Link href="/telefoni/censimento" className="font-semibold underline">Vai al censimento</Link></>;
  } else if (stato === "AFFAMATO") {
    img = IMG.fame;
    fumetto = frase ?? <>Miao… ho fame! 😿 Carica il file del censimento con qualche aggiornamento delle sedi. Ho energia per {tempoChe(resta)}.</>;
  } else if (stato === "PAUSA") {
    img = IMG.riposo;
    fumetto = frase;
  } else if (nelCorso && gp.corso.lette < gp.corso.totale) {
    img = IMG.felice;
    fumetto = frase ?? <>Ottimo! Leggi tutte e {gp.corso.totale} le lezioni e clicca «Ho letto» così partiamo super preparati! 🐾 ({gp.corso.lette}/{gp.corso.totale})</>;
  } else {
    // felice o adottato: passeggia; da fermo fa un gesto (saluta con la posa del benvenuto, dorme con quella del riposo)
    img = inAria ? IMG.onboarding : !inCammino && gesto === "dorme" ? IMG.riposo : !inCammino && gesto === "saluta" ? IMG.onboarding : IMG.felice; cammina = true;
    fumetto = frase;
  }
  if (popover) fumetto = null;
  // la posa dà l'animazione dell'immagine (globals.css, sezione del gattino)
  const posa = img === IMG.mangia ? "mastica" : img === IMG.fame || img === IMG.critico ? "sospira" : img === IMG.fantasma ? "fluttua" : img === IMG.vittoria ? "esulta" : img === IMG.riposo ? "dorme" : inCammino ? "cammina" : cammina ? gesto : "respira";
  centroRef.current = centro;
  const classi = ["gattino", cammina && !centro ? "vaga" : "", cuori ? "salta" : "", inAria ? "in-aria" : "", atterrato % 2 ? "atterra-a" : atterrato ? "atterra-b" : ""].join(" ");
  const bolla = ["gattino-fumetto", grande ? "grande" : "", lato.destra ? "a-destra" : "a-sinistra", lato.sotto ? "sotto" : ""].join(" ");

  return (
    <div ref={pista} className={`gattino-pista ${centro && !inAria ? "al-centro" : ""}`}>
      <div ref={io} className={classi}>
        {fumetto && <div className={bolla} style={lato.tel ?? undefined} role="status">{fumetto}</div>}
        {popover && (
          <div className={`${bolla} gattino-scheda`} style={lato.tel ?? undefined} role="dialog" aria-label={`Scheda di ${n}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-base font-semibold">{n} {g.adottato ? "🎀" : ""}</p>
                <p className="text-xs text-ink-muted">{NOME_STATO[stato]}{gp.prova ? " · prova" : ""}</p>
              </div>
              <span className="flex gap-1">
                <button type="button" className="gattino-tondo" onClick={() => { const v = !audio; setAudio(v); scrivi("gattino-audio", v ? "1" : null); if (v) void miagola(); }} aria-label={audio ? "Togli l'audio" : "Accendi l'audio"} title={audio ? "Audio acceso" : "Audio spento"}>{audio ? "🔊" : "🔇"}</button>
                <button type="button" className="gattino-tondo" onClick={() => { setPopover(false); setRegoleDa("aiuto"); setOnb("regole"); }} aria-label="Le regole" title="Le regole">?</button>
                <button type="button" className="gattino-tondo" onClick={() => setPopover(false)} aria-label="Chiudi">✕</button>
              </span>
            </div>
            {stato !== "ADOTTATO" && stato !== "SENZA_NOME" && (
              <>
                <p className="mt-3 flex justify-between text-xs font-semibold"><span>Energia</span><span>{pct}%</span></p>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
                  <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: pct >= 50 ? "#16a34a" : pct >= 25 ? "#eab308" : "#dc2626" }} />
                </div>
              </>
            )}
            <p className="mt-2 text-sm">
              {stato === "ADOTTATO" ? "Sono adottato: niente più fame fino al prossimo giro 😻"
                : timerNonPartito(g, ora) ? `Il mio timer parte il ${it(inizioTimer(g.giro))} alle 00:00: fino ad allora sono al 100%!`
                : stato === "PAUSA" ? (festivo(ora) ? "Oggi è festa: il mio timer è fermo 🎄" : "Pausa ferie: il mio timer è fermo 🏖️")
                : resta > 0 ? `Ho ancora energia per ${tempoChe(resta)}.` : "Non ho più energia…"}
            </p>
            {stato !== "ADOTTATO" && <p className="mt-1 text-xs text-ink-muted">Chiusura della missione: {it(gp.scadenzaGiro)} ({giorniFine === 1 ? "manca 1 giorno" : `mancano ${giorniFine} giorni`}){avanz !== null ? ` · SIM censite: ${avanz}%` : ""}</p>}
            <p className="mt-2 text-xs"><span className="font-semibold">Vite:</span> <span aria-label={`${vite} su ${VITE}`}>{"❤️".repeat(vite)}{"🤍".repeat(VITE - vite)}</span> {vite}/{VITE} · <span className="font-semibold">Pasti:</span> {g.pasti}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/telefoni/censimento" className="btn-primary text-xs" onClick={() => setPopover(false)}>Vai al censimento</Link>
              {(stato === "FELICE" || stato === "ADOTTATO" || stato === "PAUSA") && (
                <button type="button" className="btn-secondary text-xs" onClick={() => { scrivi(`${chiave}-nascosto`, "1"); setPopover(false); setNascosto(true); }}>Nascondi per ora</button>
              )}
            </div>
          </div>
        )}
        <div
          role="button" tabIndex={0} className="gattino-corpo"
          aria-label={`${n}: ${NOME_STATO[stato]}. Clic per una carezza, doppio clic per energia e tempi, trascina per spostarlo`}
          onPointerDown={giu} onPointerMove={muovi} onPointerUp={su} onPointerCancel={() => { tocco.current = null; if (premuto.current) clearTimeout(premuto.current); }}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPopover((x) => !x); } }}
        >
          {/* l'immagine guarda a sinistra: verso destra si gira */}
          <span ref={ombra} className="gattino-ombra" aria-hidden="true" />
          <span className={`gattino-verso ${cammina && verso === 1 ? "a-destra" : ""}`}>
            <span ref={corpoPasso} className="gattino-passo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt="" draggable={false} className={`posa-${posa}`} />
            </span>
          </span>
          {img === IMG.riposo && <span className="gattino-zzz" aria-hidden="true">{stato === "PAUSA" ? (festivo(ora) ? "🎄" : "🏖️") : ""}<i>z</i><i>z</i><i>z</i></span>}
          {img === IMG.vittoria && luglio && <span className="gattino-medaglia" aria-hidden="true">15<br />LUG</span>}
          {stato !== "SENZA_NOME" && !onb && (
            <button type="button" className="gattino-info" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setPopover((x) => !x); }} aria-label={`Energia e tempi di ${n}`} title="Energia e tempi">⚡</button>
          )}
          {posa === "mastica" && <span className="gattino-cuori ripeti" aria-hidden="true">{["❤", "✨", "❤", "✨"].map((c, i) => <i key={i} style={{ left: `${20 + i * 20}%`, animationDelay: `${i * 0.5}s` }}>{c}</i>)}</span>}
          {cuori > 0 && <span className="gattino-cuori" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={`${cuori}-${i}`} style={{ left: `${15 + i * 17}%`, animationDelay: `${i * 0.12}s` }}>❤</i>)}</span>}
          {img === IMG.vittoria && <span className="gattino-coriandoli" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.35}s` }} />)}</span>}
        </div>
      </div>
    </div>
  );
}

/** Le regole del gioco, dette dal gattino (dopo il battesimo e dal pulsante «?»). */
function Regole({ n, giro, scadenzaGiro, benvenuto, children }: { n: string; giro: string; scadenzaGiro: string; benvenuto: boolean; children: React.ReactNode }) {
  const parte = it(inizioTimer(giro));
  return (
    <span className="flex flex-col gap-2">
      <span className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-1 text-[13px]">
        {benvenuto && <span className="block">Che bel nome! Da oggi sono <b>{n}</b>, il tuo compagno per il Censimento delle SIM! 😺</span>}
        <span className="block">🗺️ <b>La missione:</b> coordinare le 8 sedi (DER1, DER2, DLO2, DLO4, DLO5, DLZ2, DVN1, GLS) con il file Excel su SharePoint entro il <b>{it(scadenzaGiro)}</b>, o prima se finisci in anticipo.</span>
        <span className="block">🍽️ <b>Come mangio:</b> ogni settimana carica in <i>Mezzi → Telefoni e SIM → Censimento SIM</i> il file con <b>almeno qualche aggiornamento reale</b> dalle sedi (un file identico non mi sfama), oppure fai un passo su un numero da chiudere.</span>
        <span className="block">⏱️ <b>Il timer:</b> i miei 7 giorni partono dal <b>{parte}</b>: i primi giorni sono un regalo per organizzarti. Nei festivi (25 e 26 dicembre, 1 e 6 gennaio) il timer si ferma.</span>
        <span className="block">💔 <b>Vite:</b> se resto 7 giorni senza aggiornamenti muoio… ma hai <b>2 resurrezioni</b>. Alla terza volta ti dirò addio per sempre.</span>
        <span className="block">🎀 <b>Come mi adotti:</b> tienimi in vita e completa il censimento (tutte le SIM, nessun conflitto) entro il {it(scadenzaGiro)}, o anche prima: resterò con te per sempre!</span>
        <span className="block">👆 <b>P.S.</b> Un clic su di me è una carezza, il <b>doppio clic</b> mostra la mia energia e quanto manca alla prossima pappa, e se ti copro qualcosa trascinami dove vuoi.</span>
      </span>
      {children}
    </span>
  );
}
