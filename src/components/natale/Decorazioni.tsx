"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { avvisa } from "@/lib/avvisi";
import { CHIAVE_BEFANA, type Periodo } from "./periodo";

/**
 * Addobbi di Natale (scaricati solo in stagione, vedi ./Addobbi.tsx): lucine sotto la barra in alto, albero nella barra
 * accanto alla ricerca, cappello sul logo, e il 7 gennaio la Befana che si porta via l'albero nel sacco.
 * Solo SVG e CSS, niente immagini né librerie. Con "riduci animazioni" le luci restano accese ferme e la Befana non vola.
 * Luci, palline e stella brillano per meno di 5 secondi e poi restano accese (WCAG 2.2.2: niente lampeggi senza fine,
 * e nessun lavoro per il browser per il resto della giornata); si anima solo l'opacità, l'alone è fisso.
 */
/** soloLogo: nella pagina di accesso solo il cappello sul logo (la neve c'è già). */
export function Decorazioni({ periodo, anno, soloLogo = false }: { periodo: Periodo; anno: number; soloLogo?: boolean }) {
  const [loghi, setLoghi] = useState<Element[]>([]);
  // l'albero sta nella barra in alto, nel posto [data-albero-natale] accanto alla ricerca: non copre niente
  const [posto, setPosto] = useState<Element | null>(null);
  const [festa, setFesta] = useState(false);
  const [fase, setFase] = useState<"albero" | "arriva" | "via" | "finito">(periodo === "befana" ? "arriva" : "albero");
  const [lucine, setLucine] = useState(0);
  const [volo, setVolo] = useState<React.CSSProperties>({});
  const ridotto = useRef(false);

  useEffect(() => {
    if (periodo === "albero") setLoghi([...document.querySelectorAll("[data-logo-natale]")]);
    setPosto(document.querySelector("[data-albero-natale]"));
    ridotto.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const conta = () => setLucine(Math.ceil(window.innerWidth / 44));
    conta(); window.addEventListener("resize", conta);
    if (periodo !== "befana") return () => window.removeEventListener("resize", conta);
    // la Befana: arriva sotto l'albero (2,4 s), l'albero salta nel sacco, riparte (2,6 s)
    const fine = () => { try { localStorage.setItem(CHIAVE_BEFANA, String(anno)); } catch { /* niente */ } setFase("finito"); avvisa("La Befana si è portata via le feste. Ci vediamo a dicembre! 🧹", { tipo: "info", secondi: 6 }); };
    if (ridotto.current) { const t = setTimeout(fine, 800); return () => { clearTimeout(t); window.removeEventListener("resize", conta); }; }
    const t1 = setTimeout(() => setFase("via"), 2600), t2 = setTimeout(fine, 5800);
    return () => { clearTimeout(t1); clearTimeout(t2); window.removeEventListener("resize", conta); };
  }, [periodo, anno]);

  // la Befana punta all'albero: si misura dopo che è comparso nella barra
  useEffect(() => {
    if (periodo !== "befana" || !posto) return;
    const raf = requestAnimationFrame(() => {
      const r = posto.querySelector(".natale-albero")?.getBoundingClientRect();
      if (!r || !r.width) return;
      const W = window.innerWidth < 768 ? 120 : 170, H = W * (114 / 170);
      const bx = r.left + r.width / 2, by = r.top + r.height / 2;
      const left = Math.max(8, Math.min(window.innerWidth - W - 8, bx - W * 0.32)), top = r.bottom + 18;
      // il sacco è al 32% della larghezza e al 78% dell'altezza della Befana
      setVolo({ ["--bl" as string]: `${left}px`, ["--bt" as string]: `${top}px`, ["--sx" as string]: `${left + W * 0.32 - bx}px`, ["--sy" as string]: `${top + H * 0.78 - by}px` });
    });
    return () => cancelAnimationFrame(raf);
  }, [periodo, posto]);

  const auguri = () => { setFesta(true); setTimeout(() => setFesta(false), 2200); avvisa("Buone feste da FleetDSP! 🎄", { tipo: "info", secondi: 3 }); };

  const cappelli = loghi.map((el, i) => createPortal(<span className={`natale-cappello ${el.getAttribute("data-logo-natale") === "grande" ? "grande" : ""}`} aria-hidden><Cappello /></span>, el, `c${i}`));
  if (soloLogo) return <><style>{STILE}</style>{cappelli}</>;
  if (fase === "finito") return null;
  const albero = (
    <span className={`natale-albero ${festa ? "festa" : ""} ${fase === "via" ? "nel-sacco" : ""}`} style={volo}>
      <button type="button" className="albero" onClick={auguri} aria-label="Albero di Natale: auguri" title="Buone feste!">
        <Albero />
      </button>
    </span>
  );
  return (
    <>
      <style>{STILE}</style>
      {cappelli}
      {periodo === "albero" && (
        <div className="natale-ghirlanda" aria-hidden>
          {Array.from({ length: lucine }, (_, i) => <span key={i} style={{ left: `${(i + 0.5) * (100 / lucine)}%`, animationDelay: `${(i % 5) * 0.37}s` }} className={`lc lc${i % 5}`} />)}
        </div>
      )}
      {posto && createPortal(albero, posto)}
      {periodo === "befana" && !ridotto.current && (
        <div className={`natale-befana ${fase === "via" ? "riparte" : ""}`} style={volo} aria-hidden>
          <Befana conAlbero={fase === "via"} />
        </div>
      )}
    </>
  );
}

/** Cappello di Babbo Natale per il logo. */
function Cappello() {
  return (
    <svg viewBox="0 0 64 52" width="100%" height="100%">
      <path d="M8 40 Q14 14 34 8 Q50 4 56 18 Q52 14 46 16 Q40 22 44 40 Z" fill="#d62839" />
      <path d="M34 8 Q50 4 56 18 Q52 14 46 16 Q42 12 34 8 Z" fill="#b51f30" />
      <rect x="4" y="36" width="46" height="12" rx="6" fill="#fff" />
      <circle cx="56" cy="20" r="6.5" fill="#fff" />
      <path d="M10 40 h36" stroke="#e8eef5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Albero() {
  const palle: [number, number, string][] = [[50, 38, "#e63946"], [38, 56, "#ffd166"], [62, 60, "#4cc9f0"], [46, 74, "#f72585"], [30, 86, "#ffd166"], [68, 84, "#e63946"], [56, 96, "#4cc9f0"], [40, 100, "#f72585"], [74, 102, "#ffd166"], [24, 104, "#4cc9f0"]];
  return (
    <svg viewBox="0 0 100 132" width="100%" height="100%" role="img" aria-hidden>
      <rect x="44" y="108" width="12" height="14" rx="2" fill="#7a4a24" />
      <path d="M50 12 L76 50 L64 50 L84 80 L70 80 L92 110 L8 110 L30 80 L16 80 L36 50 L24 50 Z" fill="#1d7a4b" />
      <path d="M50 12 L76 50 L64 50 L84 80 L70 80 L92 110 L50 110 Z" fill="#17673f" />
      <path d="M32 48 Q50 58 70 46 M24 78 Q50 90 78 76 M16 106 Q50 118 86 104" stroke="#f4c542" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity=".9" />
      {palle.map(([x, y, c], i) => <circle key={i} className="palla" cx={x} cy={y} r="4.2" fill={c} style={{ animationDelay: `${(i * 0.29) % 1.6}s` }} />)}
      <polygon className="stella" points="50,1 53.5,9.5 62.5,9.8 55.5,15.4 58,24 50,19 42,24 44.5,15.4 37.5,9.8 46.5,9.5" fill="#ffd34d" stroke="#f4a300" strokeWidth="1" />
      <rect x="10" y="114" width="20" height="16" rx="2" fill="#c0392b" /><rect x="18" y="114" width="4" height="16" fill="#ffd34d" /><rect x="10" y="120" width="20" height="4" fill="#ffd34d" />
      <rect x="68" y="117" width="22" height="13" rx="2" fill="#2563eb" /><rect x="77" y="117" width="4" height="13" fill="#fff" /><rect x="68" y="121.5" width="22" height="4" fill="#fff" />
    </svg>
  );
}

/** La Befana in volo sulla scopa: scialle, fazzoletto annodato, gonna con le toppe e il sacco. */
function Befana({ conAlbero }: { conAlbero: boolean }) {
  return (
    <svg viewBox="0 0 180 120" width="100%" height="100%">
      {/* scopa */}
      <line x1="18" y1="86" x2="168" y2="62" stroke="#7a4a24" strokeWidth="4" strokeLinecap="round" />
      <path d="M22 84 L-2 72 L0 100 L-4 112 L26 92 Z" fill="#d9a441" stroke="#a8741d" strokeWidth="1.5" />
      <path d="M2 80 L20 86 M0 92 L22 88 M2 104 L22 90" stroke="#a8741d" strokeWidth="1.2" />
      {/* sacco, con dentro l'albero quando lo ha preso */}
      <g transform="translate(36 70)">
        {conAlbero && <g transform="translate(6 -26) scale(.32)"><path d="M50 12 L76 50 L64 50 L84 80 L70 80 L92 110 L8 110 L30 80 L16 80 L36 50 L24 50 Z" fill="#1d7a4b" /><polygon points="50,1 53.5,9.5 62.5,9.8 55.5,15.4 58,24 50,19 42,24 44.5,15.4 37.5,9.8 46.5,9.5" fill="#ffd34d" /></g>}
        <path d="M2 6 Q-6 30 16 40 Q40 44 42 22 Q40 4 30 2 Q16 -2 2 6 Z" fill="#8b5a2b" stroke="#5e3b17" strokeWidth="1.5" />
        <path d="M4 6 Q20 12 34 4" stroke="#5e3b17" strokeWidth="2" fill="none" />
      </g>
      {/* gonna con le toppe e gambe */}
      <path d="M78 74 Q72 100 92 104 L120 98 Q122 84 112 70 Z" fill="#6d2a3a" />
      <rect x="86" y="84" width="9" height="8" fill="#2f6f8f" transform="rotate(-8 90 88)" /><rect x="104" y="80" width="8" height="7" fill="#c98b2b" transform="rotate(6 108 84)" />
      <path d="M96 103 L94 116 L104 116 M112 99 L114 112 L124 111" stroke="#222" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* corpo e scialle */}
      <path d="M84 72 Q86 46 102 42 Q118 44 120 72 Z" fill="#2b2b33" />
      <path d="M86 52 Q102 64 120 50 L118 60 Q102 70 88 62 Z" fill="#45454f" />
      {/* braccia sulla scopa */}
      <path d="M92 58 Q108 72 132 68 M112 56 Q126 66 146 64" stroke="#2b2b33" strokeWidth="6" fill="none" strokeLinecap="round" />
      <circle cx="134" cy="68" r="3.6" fill="#f1c7a3" /><circle cx="148" cy="64" r="3.6" fill="#f1c7a3" />
      {/* testa con fazzoletto */}
      <circle cx="104" cy="32" r="12" fill="#f1c7a3" />
      <path d="M110 34 Q122 36 116 41" fill="#e7b48f" stroke="#c98d6b" strokeWidth="1" />
      <circle cx="108" cy="29" r="1.4" fill="#222" />
      <path d="M90 34 Q88 14 106 14 Q122 16 118 30 Q110 22 96 26 Z" fill="#7b2d8b" />
      <path d="M92 34 Q86 42 82 40 Q86 36 90 32" fill="#7b2d8b" />
      <path d="M94 20 l3 2 M104 17 l2 3 M112 20 l2 2" stroke="#f4c542" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

const STILE = `
.natale-ghirlanda{position:absolute;left:0;right:0;bottom:-11px;height:14px;pointer-events:none;z-index:1}
.natale-ghirlanda::before{content:"";position:absolute;left:0;right:0;top:0;height:8px;border-bottom:1.5px solid rgba(40,60,40,.55);border-radius:0 0 50% 50%/0 0 100% 100%}
.natale-ghirlanda .lc{position:absolute;top:5px;width:6px;height:9px;margin-left:-3px;border-radius:50% 50% 45% 45%;box-shadow:0 2px 8px 2px var(--c);animation:lucina 1.1s ease-in-out 3 alternate both}
.natale-ghirlanda .lc::before{content:"";position:absolute;left:1px;top:-2px;width:4px;height:3px;background:#555;border-radius:1px}
.lc0{background:#ff4d5e;--c:#ff4d5e}.lc1{background:#ffd34d;--c:#ffd34d}.lc2{background:#3ddc84;--c:#3ddc84}.lc3{background:#4cc9f0;--c:#4cc9f0}.lc4{background:#f72585;--c:#f72585}
@keyframes lucina{0%{opacity:.35}100%{opacity:1}}
.natale-albero{display:block;width:34px;height:46px;margin-top:6px;transition:transform .7s cubic-bezier(.5,-0.4,.7,1),opacity .7s}
.natale-albero .albero{display:block;width:100%;height:100%;min-width:0;min-height:0;padding:0;border:0;background:none;cursor:pointer;filter:drop-shadow(0 2px 3px rgba(15,23,42,.2));transition:transform .2s}
.natale-albero .albero:hover{transform:translateY(-2px) rotate(-3deg)}
.natale-albero .palla{animation:palla 1.1s ease-in-out 3 alternate both}
.natale-albero .stella{transform-origin:50px 13px;filter:drop-shadow(0 0 3px #ffd34d);animation:palla 1.1s ease-in-out 3 alternate both}
.natale-albero.festa .palla{animation:palla-festa .25s ease-in-out 8 alternate}
.natale-albero.festa .stella{animation:giro 1s linear 2}
.natale-albero.nel-sacco{transform:translate(var(--sx),var(--sy)) scale(.15);opacity:0}
@keyframes palla{0%{opacity:.55}100%{opacity:1}}
@keyframes palla-festa{0%{opacity:.4}100%{opacity:1}}
@keyframes giro{to{transform:rotate(360deg)}}
.natale-befana{position:fixed;z-index:31;width:170px;height:114px;pointer-events:none;left:-200px;top:30vh;animation:befana-arriva 2.4s cubic-bezier(.3,.7,.4,1) forwards}
.natale-befana svg{animation:dondola .9s ease-in-out infinite alternate}
.natale-befana.riparte{left:var(--bl);top:var(--bt);animation:befana-riparte 2.6s cubic-bezier(.6,0,.8,.6) .5s forwards}
@keyframes befana-arriva{to{left:var(--bl);top:var(--bt)}}
@keyframes befana-riparte{to{left:calc(100vw + 40px);top:40vh;transform:rotate(8deg)}}
@keyframes dondola{from{transform:translateY(-4px) rotate(-3deg)}to{transform:translateY(4px) rotate(2deg)}}
@media (max-width:767px){
  .natale-albero{width:28px;height:38px;margin-top:4px}
  .natale-befana{width:120px;height:80px}
}
@media (prefers-reduced-motion:reduce){.natale-ghirlanda .lc,.natale-albero .palla,.natale-albero .stella,.natale-befana svg{animation:none}.natale-ghirlanda .lc{opacity:1}}
.natale-cappello{position:absolute;pointer-events:none;width:82%;top:-50%;right:-34%;transform:rotate(18deg);filter:drop-shadow(0 1px 1px rgba(0,0,0,.25));animation:cappello .5s cubic-bezier(.3,1.6,.6,1) both}
.natale-cappello.grande{width:36%;top:7%;left:-1%;right:auto;transform:rotate(-16deg)}
@keyframes cappello{from{opacity:0;translate:0 -6px}to{opacity:1;translate:0 0}}
@media print{.natale-ghirlanda,.natale-albero,.natale-befana,.natale-cappello{display:none}}
`;
