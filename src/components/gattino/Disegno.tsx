"use client";

import { useEffect, useId, useRef } from "react";

/**
 * Il gattino disegnato (titolare 11/12/2026: «le immagini sono ingessate», prova in chat approvata): forme vettoriali
 * con luce e ombra, ogni parte animata a parte (respiro, occhi che sbattono e seguono il dito, coda, orecchie, zampe
 * che camminano o penzolano, zampa che saluta, posa acciambellata per dormire). Niente immagini da scaricare.
 * Disegnato verso sinistra come le vecchie immagini: chi lo usa lo gira con scaleX(-1) per farlo andare a destra.
 */
export type Posa = "felice" | "saluta" | "fame" | "male" | "mangia" | "dorme" | "fantasma" | "adottato";

const COLORI: Record<"base" | "male" | "fantasma", Record<string, string>> = {
  base: { pelo: "#f0913f", pancia: "#fff1de", strisce: "#c8642a", scuro: "#d97a32", rosa: "#f47c99", baffi: "#7a4a2a" },
  male: { pelo: "#d9a77c", pancia: "#f4e6d6", strisce: "#b0805e", scuro: "#c08f68", rosa: "#e3a3b3", baffi: "#7a5a4a" },
  fantasma: { pelo: "#d7e8f8", pancia: "#f4f9ff", strisce: "#b5cde6", scuro: "#c3d8ee", rosa: "#e9c6d6", baffi: "#9fb4cb" },
};

export function Disegno({ posa, cammina = false, aria = false, coccole = false, versoSchermo = -1, className = "" }: {
  posa: Posa;
  cammina?: boolean;
  /** preso in braccio o in caduta: zampe che penzolano, bocca a "o" */
  aria?: boolean;
  /** appena accarezzato: occhi chiusi felici, testa che si strofina */
  coccole?: boolean;
  /** dove guarda sullo schermo (1 = destra, -1 = sinistra): serve agli occhi che seguono il dito */
  versoSchermo?: 1 | -1;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const stato = useRef({ posa, cammina, aria, coccole, versoSchermo });
  stato.current = { posa, cammina, aria, coccole, versoSchermo };

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const q = (s: string) => el.querySelector(`[data-p="${s}"]`) as SVGGraphicsElement | null;
    const p = {
      fig: q("fig"), sleep: q("sleep"), corpo: q("corpo"), coda: q("coda"), testa: q("testa"), occhi: q("occhi"), felici: q("felici"), lacrima: q("lacrima"),
      bocca: q("bocca"), boccaO: q("boccaO"), orL: q("orL"), orR: q("orR"), aureola: q("aureola"), medaglia: q("medaglia"), ciotola: q("ciotola"),
      zF1: q("zF1"), zF2: q("zF2"), zB1: q("zB1"), zB2: q("zB2"), sCorpo: q("sCorpo"), sTesta: q("sTesta"), sCoda: q("sCoda"),
    };
    const tr = (g: SVGGraphicsElement | null, v: string) => g?.setAttribute("transform", v);
    const vedi = (g: SVGGraphicsElement | null, on: boolean) => g?.setAttribute("display", on ? "inline" : "none");
    const ridotto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, t = 0, last = performance.now(), blink = 0, prossimo = 2, fase = 0, lx = 0, ly = 0, ptr: { x: number; y: number } | null = null, colori = "";
    const muovi = (e: PointerEvent) => { ptr = { x: e.clientX, y: e.clientY }; };
    addEventListener("pointermove", muovi, { passive: true });

    const frame = (now: number) => {
      const dt = ridotto ? 0 : Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      const s = stato.current, dorme = s.posa === "dorme", triste = s.posa === "fame" || s.posa === "male";
      const c = s.posa === "male" ? "male" : s.posa === "fantasma" ? "fantasma" : "base";
      if (c !== colori) { colori = c; for (const [k, v] of Object.entries(COLORI[c])) el.style.setProperty(`--g-${k}`, v); }
      vedi(p.fig, !dorme); vedi(p.sleep, dorme);
      vedi(p.aureola, s.posa === "fantasma"); vedi(p.medaglia, s.posa === "adottato"); vedi(p.ciotola, s.posa === "mangia"); vedi(p.lacrima, triste);
      if (dorme) {
        const r = Math.sin(t * 1.4);
        tr(p.sCorpo, `scale(1 ${1 + r * 0.045})`); tr(p.sTesta, `translate(0 ${-r * 1.2}) rotate(${r * 1.5} 34 -10)`); tr(p.sCoda, `rotate(${Math.sin(t * 0.5) * 2} -44 -14)`);
      } else {
        // respiro, tremore se sta male
        const tremo = s.posa === "male" ? Math.sin(t * 60) * 1 : 0;
        tr(p.corpo, `translate(${tremo} 0) scale(1 ${1 + Math.sin(t * 2.4) * 0.025})`);
        // occhi: seguono il dito, sbattono; chiusi e felici con le coccole, mangiando, adottato
        if (t > prossimo) { blink = 0.14; prossimo = t + 2 + Math.random() * 3.5; } blink = Math.max(0, blink - dt);
        if (ptr) {
          const r = el.getBoundingClientRect(), hx = r.left + r.width * (s.versoSchermo === 1 ? 0.7 : 0.3), hy = r.top + r.height * 0.35;
          const a = Math.atan2(ptr.y - hy, (ptr.x - hx) * s.versoSchermo);
          lx += (Math.cos(a) * 2.6 - lx) * 0.2; ly += (Math.sin(a) * 2.2 - ly) * 0.2;
        }
        const felici = s.coccole || s.posa === "mangia" || s.posa === "adottato";
        vedi(p.felici, felici); vedi(p.occhi, !felici);
        tr(p.occhi, `translate(${lx} ${ly}) translate(29 -82) scale(${triste ? 1.15 : 1} ${(blink > 0 ? 0.12 : 1) * (triste ? 1.15 : 1)}) translate(-29 82)`);
        vedi(p.bocca, !s.aria); vedi(p.boccaO, s.aria);
        // testa: giù a mangiare, si strofina con le coccole, un po' giù se triste
        const mangia = s.posa === "mangia" ? (Math.sin(t * 9) > 0 ? 16 : 10) : 0, strofina = s.coccole ? Math.sin(t * 6) * 6 : 0;
        tr(p.testa, `rotate(${ly * 2 + mangia + strofina + (triste ? 6 : 0)} 18 -58)`);
        // orecchie: giù se triste, appiattite con le coccole, scatto ogni tanto
        const scatto = Math.sin(t * 0.9) > 0.97 ? -12 : 0, giu = triste ? 22 : s.coccole ? 12 : 0;
        tr(p.orL, `rotate(${-giu + scatto} 10 -100)`); tr(p.orR, `rotate(${giu} 46 -100)`);
        // coda
        const coda = Math.sin(t * (s.cammina ? 7 : s.coccole ? 5 : 1.8)) * (s.cammina ? 14 : 10) + (triste ? 35 : s.posa === "adottato" ? -12 : 0);
        tr(p.coda, `rotate(${coda} -30 -40)`);
        // zampe: camminano, penzolano in aria, una saluta
        if (s.cammina) fase += dt * 10;
        const sw = s.cammina ? Math.sin(fase) * 26 : 0, pz = s.aria ? Math.sin(t * 9) * 8 + 10 : 0;
        const saluto = s.posa === "saluta" ? -110 + Math.sin(t * 8) * 18 : 0;
        tr(p.zF2, `rotate(${(saluto || sw + pz)} 30 -24)`); tr(p.zB1, `rotate(${sw - pz} -22 -26)`);
        tr(p.zF1, `rotate(${-sw + pz} 20 -26)`); tr(p.zB2, `rotate(${-sw - pz} -12 -24)`);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", muovi); };
  }, []);

  const v = (k: string) => `var(--g-${k})`;
  const luce = `url(#${id}l)`, ombra = `url(#${id}o)`;
  return (
    <svg ref={svg} viewBox="-72 -136 144 144" className={className} aria-hidden="true"
      style={{ overflow: "visible", ...Object.fromEntries(Object.entries(COLORI[posa === "male" ? "male" : posa === "fantasma" ? "fantasma" : "base"]).map(([k, c]) => [`--g-${k}`, c])) } as React.CSSProperties}>
      <defs>
        <radialGradient id={`${id}l`} cx=".34" cy=".26" r=".6"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".55" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}o`} cx=".42" cy=".32" r=".75"><stop offset=".55" stopColor="#3a1a05" stopOpacity="0" /><stop offset="1" stopColor="#3a1a05" stopOpacity=".28" /></radialGradient>
      </defs>
      {/* disegnato verso destra e girato: guarda a sinistra come le vecchie immagini */}
      <g transform="scale(-1 1)">
        <g data-p="fig">
          <g data-p="corpo">
            <g data-p="coda"><path d="M-30,-40 C-58,-44 -66,-74 -54,-96" fill="none" stroke={v("pelo")} strokeWidth="10" strokeLinecap="round" /><path d="M-60,-72 l7,3 M-62,-84 l7,1" stroke={v("strisce")} strokeWidth="3" strokeLinecap="round" /></g>
            <g data-p="zB1"><rect x="-28" y="-26" width="12" height="26" rx="6" fill={v("scuro")} /></g>
            <g data-p="zF1"><rect x="14" y="-26" width="12" height="26" rx="6" fill={v("scuro")} /></g>
            <ellipse cx="0" cy="-36" rx="36" ry="25" fill={v("pelo")} />
            <path d="M-14,-58 q4,10 0,20 M-2,-60 q4,11 0,22 M-26,-52 q4,8 0,15" stroke={v("strisce")} strokeWidth="4" fill="none" strokeLinecap="round" />
            <ellipse cx="12" cy="-30" rx="17" ry="15" fill={v("pancia")} />
            <ellipse cx="0" cy="-36" rx="36" ry="25" fill={ombra} /><ellipse cx="0" cy="-36" rx="36" ry="25" fill={luce} />
            <g data-p="medaglia"><path d="M18,-50 l-6,14 M24,-50 l6,14" stroke="#e5484d" strokeWidth="4" /><circle cx="21" cy="-32" r="8" fill="#f2c14e" stroke="#c9952a" strokeWidth="2" /></g>
            <g data-p="zB2"><rect x="-18" y="-24" width="12" height="24" rx="6" fill={v("pelo")} /><ellipse cx="-12" cy="-2" rx="8" ry="4" fill={v("pancia")} /></g>
            <g data-p="zF2"><rect x="24" y="-24" width="12" height="24" rx="6" fill={v("pelo")} /><ellipse cx="30" cy="-2" rx="8" ry="4" fill={v("pancia")} /></g>
          </g>
          <g data-p="testa">
            <g data-p="orL"><path d="M2,-94 L6,-128 L24,-104 Z" fill={v("pelo")} stroke={v("pelo")} strokeWidth="4" strokeLinejoin="round" /><path d="M8,-100 L9,-118 L19,-105 Z" fill={v("rosa")} /></g>
            <g data-p="orR"><path d="M34,-104 L52,-128 L56,-94 Z" fill={v("pelo")} stroke={v("pelo")} strokeWidth="4" strokeLinejoin="round" /><path d="M40,-105 L50,-118 L51,-100 Z" fill={v("rosa")} /></g>
            <ellipse cx="29" cy="-80" rx="36" ry="30" fill={v("pelo")} />
            <path d="M22,-108 v8 M29,-110 v10 M36,-108 v8" stroke={v("strisce")} strokeWidth="3.5" strokeLinecap="round" />
            <ellipse cx="29" cy="-66" rx="20" ry="13" fill={v("pancia")} />
            <ellipse cx="29" cy="-80" rx="36" ry="30" fill={ombra} /><ellipse cx="29" cy="-80" rx="36" ry="30" fill={luce} />
            <ellipse cx="10" cy="-68" rx="6" ry="4" fill={v("rosa")} opacity=".45" /><ellipse cx="48" cy="-68" rx="6" ry="4" fill={v("rosa")} opacity=".45" />
            <g data-p="occhi">
              <ellipse cx="17" cy="-82" rx="5.5" ry="7" fill="#1d1b26" /><circle cx="19" cy="-85" r="2" fill="#fff" />
              <ellipse cx="41" cy="-82" rx="5.5" ry="7" fill="#1d1b26" /><circle cx="43" cy="-85" r="2" fill="#fff" />
            </g>
            <path data-p="felici" d="M11,-81 q6,-7 12,0 M35,-81 q6,-7 12,0" stroke="#1d1b26" strokeWidth="3" fill="none" strokeLinecap="round" display="none" />
            <path data-p="lacrima" d="M44,-74 q-3,6 0,8 q3,-2 0,-8" fill="#7cc4f2" display="none" />
            <path d="M26,-72 h6 l-3,3.5 z" fill="#e9687f" />
            <path data-p="bocca" d="M24,-66 q2.5,3 5,0 q2.5,3 5,0" stroke="#1d1b26" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <ellipse data-p="boccaO" cx="29" cy="-64" rx="3.5" ry="4" fill="#9b2d48" display="none" />
            <path d="M2,-72 h-14 M3,-68 l-13,4 M56,-72 h14 M55,-68 l13,4" stroke={v("baffi")} strokeWidth="1.4" strokeLinecap="round" />
            <ellipse data-p="aureola" cx="29" cy="-128" rx="18" ry="5" fill="none" stroke="#f2c14e" strokeWidth="3" display="none" />
          </g>
          <g data-p="ciotola" display="none"><path d="M58,-14 h40 l-5,14 h-30 z" fill="#c9d3df" /><ellipse cx="78" cy="-14" rx="20" ry="4" fill="#8a5a3c" /></g>
        </g>
        {/* dorme: acciambellato, coda intorno, testa sulle zampe */}
        <g data-p="sleep" display="none">
          <g data-p="sCorpo">
            <ellipse cx="-24" cy="-24" rx="24" ry="22" fill={v("pelo")} />
            <ellipse cx="-4" cy="-21" rx="44" ry="22" fill={v("pelo")} />
            <path d="M-34,-40 q6,8 2,16 M-20,-44 q6,9 2,18 M-6,-44 q6,9 2,18" stroke={v("strisce")} strokeWidth="4" fill="none" strokeLinecap="round" />
            <ellipse cx="-4" cy="-21" rx="44" ry="22" fill={ombra} /><ellipse cx="-14" cy="-26" rx="40" ry="20" fill={luce} />
          </g>
          <g data-p="sCoda">
            <path d="M-44,-14 C-60,0 -36,8 4,6 C26,5 44,2 52,-6" fill="none" stroke={v("pelo")} strokeWidth="12" strokeLinecap="round" />
            <path d="M-28,4 l2,-7 M-8,7 l1,-7 M14,6 l0,-7" stroke={v("strisce")} strokeWidth="3" strokeLinecap="round" />
          </g>
          <ellipse cx="22" cy="-6" rx="9" ry="5" fill={v("pancia")} /><ellipse cx="38" cy="-5" rx="9" ry="5" fill={v("pancia")} />
          <g data-p="sTesta">
            <path d="M14,-40 L8,-62 L28,-48 Z" fill={v("pelo")} stroke={v("pelo")} strokeWidth="4" strokeLinejoin="round" />
            <path d="M44,-46 L62,-58 L58,-36 Z" fill={v("pelo")} stroke={v("pelo")} strokeWidth="4" strokeLinejoin="round" />
            <path d="M14,-44 L12,-55 L22,-48 Z" fill={v("rosa")} />
            <ellipse cx="34" cy="-26" rx="28" ry="22" fill={v("pelo")} />
            <path d="M28,-46 v7 M35,-47 v8 M42,-45 v7" stroke={v("strisce")} strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="37" cy="-15" rx="15" ry="9" fill={v("pancia")} />
            <ellipse cx="34" cy="-26" rx="28" ry="22" fill={ombra} /><ellipse cx="34" cy="-26" rx="28" ry="22" fill={luce} />
            <path d="M20,-27 q5,4 10,0 M40,-27 q5,4 10,0" stroke="#1d1b26" strokeWidth="2.6" fill="none" strokeLinecap="round" />
            <ellipse cx="18" cy="-19" rx="5" ry="3" fill={v("rosa")} opacity=".5" /><ellipse cx="52" cy="-19" rx="5" ry="3" fill={v("rosa")} opacity=".5" />
            <path d="M33,-20 h5 l-2.5,3 z" fill="#e9687f" />
            <path d="M32,-15 q2,2 4,0 q2,2 4,0" stroke="#1d1b26" strokeWidth="1.5" fill="none" strokeLinecap="round" />
            <path d="M14,-18 h-10 M58,-18 h10" stroke={v("baffi")} strokeWidth="1.3" strokeLinecap="round" />
          </g>
        </g>
      </g>
    </svg>
  );
}
