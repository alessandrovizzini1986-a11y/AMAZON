"use client";

import { useEffect, useRef, useState } from "react";
import type { Meteo } from "./meteo";
import { FRASI_FESTA, type Festa, type Maschera } from "../feste/calendario";

/** Cosa dice il furgoncino: promemoria sul lavoro (la pagina è pubblica: niente dati) e frasi sul meteo. */
const FRASI = [
  "Buon lavoro! 🚐", "Hai guardato il Da fare di oggi?", "Le fatture Amazon le hai caricate?", "Il tracking del lunedì l'hai controllato?",
  "Fine mese: Zucchetti e tracking tornano?", "Forecast nuovo caricato? 📈", "Documenti da mandare: cosa manca?", "Ricordati il Telepass del mese!",
  "Export Q8 elaborato? ⛽", "Furgoni in arrivo: date confermate?", "Rotte pagate meno? Guarda «Da contestare»", "Quanti furgoni per station?",
  "Un dubbio? Ci sono le Istruzioni 📖", "Una sigla strana? Prova il Glossario", "Costo di un pacco: margine positivo?", "Le buste del mese sono arrivate?",
];
const FRASI_METEO: Record<string, string[]> = {
  sole: ["Bella giornata per consegnare! ☀", "Occhiali da sole: pronti 😎", "Acqua in cabina, fa caldo?"],
  nuvole: ["Cielo coperto, ma si consegna lo stesso ☁", "Forse piove dopo: occhio ai pacchi"],
  pioggia: ["Piove: guida piano e fari accesi ☔", "Pacchi all'asciutto, mi raccomando", "Tergicristalli a posto?"],
  temporale: ["Temporale: oggi niente fretta ⛈", "Fulmini! Meglio aspettare al coperto"],
  grandine: ["Grandine! Al coperto, se si può", "Speriamo niente bozzi sui furgoni…"],
  neve: ["Gomme invernali o catene? ❄", "Strade scivolose: occhio in curva"],
  nebbia: ["Nebbia: fendinebbia accesi! 🌫", "Passa il mouse: la nebbia si dirada"],
  notte: ["Si lavora fino a tardi? 🌙", "Fari accesi: buonanotte furgoni"],
};

/**
 * L'assistente della pagina di accesso fuori dalle feste: un furgoncino delle consegne che arriva, parcheggia e si veste
 * col meteo (occhiali da sole, tergicristalli, fendinebbia, neve sul tetto, ombrellino, fari di notte). Toccandolo dice
 * una frase. Decorativo: nascosto ai lettori di schermo.
 */
export function Furgoncino({ m, festa = null, maschera = null, evento = null }: { m: Meteo; festa?: Festa | null; maschera?: Maschera | null; evento?: string | null }) {
  const [frase, setFrase] = useState<string | null>(null);
  const [salto, setSalto] = useState(0);
  const sacchetto = useRef<string[]>([]);
  const chiave = m.notte ? "notte" : m.tipo;
  useEffect(() => {
    // all'arrivo saluta con una frase sul meteo
    // alba e tramonto non si commentano se piove, nevica o c'è nebbia: lì conta il meteo
    const coperto = ["pioggia", "temporale", "grandine", "neve", "nebbia"].includes(m.tipo);
    const ev = evento && !(coperto && /alba|tramonto/.test(evento)) ? evento : null;
    const prima = festa === "carnevale" && maschera ? maschera.frase : festa ? FRASI_FESTA[festa][0] : ev ?? FRASI_METEO[chiave]?.[0];
    const t = setTimeout(() => setFrase(prima ?? "Ciao! 🚐"), 2600);
    const via = setTimeout(() => setFrase(null), 8000);
    return () => { clearTimeout(t); clearTimeout(via); };
  }, [chiave, festa, maschera, evento, m.tipo]);
  const parla = () => {
    if (!sacchetto.current.length) sacchetto.current = [...FRASI, ...(FRASI_METEO[chiave] ?? []), ...(FRASI_METEO[chiave] ?? []), ...(festa ? [...FRASI_FESTA[festa], ...FRASI_FESTA[festa]] : []), ...(maschera ? [maschera.frase] : []), ...(evento ? [evento, evento] : [])].sort(() => Math.random() - 0.5);
    setFrase(sacchetto.current.pop()!);
    setSalto((x) => x + 1);
  };
  useEffect(() => { if (!frase) return; const t = setTimeout(() => setFrase(null), 5500); return () => clearTimeout(t); }, [frase, salto]);

  const corpo = !maschera ? "#1f5fa8" : maschera.motivo ? `url(#fv-${maschera.motivo})` : maschera.corpo;
  const pioggia = m.tipo === "pioggia" || m.tipo === "temporale" || m.tipo === "grandine";
  const fari = m.notte || m.tipo === "nebbia" || m.tipo === "temporale";
  return (
    <div aria-hidden="true" className="furgoncino" onClick={parla} title="">
      {frase && <div className="furgoncino-fumetto">{frase}</div>}
      <svg key={salto} viewBox="0 -22 170 122" className="furgoncino-corpo" width="150" height="108">
        <defs>
          <pattern id="fv-rombi" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill={maschera?.corpo} /><rect width="8" height="8" fill={maschera?.secondo} /><rect x="8" y="8" width="8" height="8" fill="#f5b700" /></pattern>
          <pattern id="fv-scacchi" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill={maschera?.corpo} /><rect width="6" height="6" fill={maschera?.secondo} /><rect x="6" y="6" width="6" height="6" fill={maschera?.secondo} /></pattern>
          <pattern id="fv-righe" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill={maschera?.corpo} /><rect width="5" height="10" fill={maschera?.secondo} /></pattern>
          <pattern id="fv-toppe" width="22" height="18" patternUnits="userSpaceOnUse"><rect width="22" height="18" fill={maschera?.corpo} /><rect x="2" y="2" width="8" height="6" fill={maschera?.secondo} /><rect x="12" y="10" width="7" height="6" fill="#e2574c" /></pattern>
        </defs>
        {/* fascio dei fari (notte, nebbia, temporale) */}
        {fari && <path d="M150 62 L170 50 L170 82 Z" fill={m.tipo === "nebbia" ? "rgba(255,226,120,.55)" : "rgba(255,240,170,.45)"} className="furgoncino-fascio" />}
        {/* ombrellino con la grandine */}
        {m.tipo === "grandine" && <g><path d="M40 12 Q78 -8 116 12 Z" fill="#e2574c" /><path d="M78 12 L78 30" stroke="#555" strokeWidth="2.5" /></g>}
        {/* carrozzeria */}
        <rect x="14" y="26" width="112" height="50" rx="10" fill={corpo} />
        <path d="M120 38 L140 40 Q152 44 154 58 L154 72 Q154 76 150 76 L120 76 Z" fill={maschera ? corpo : "#2a74c4"} />
        {maschera?.id === "balanzone" && <path d="M120 58 L154 58 L154 64 L120 64 Z" fill="#fff" />}
        <rect x="14" y="62" width="140" height="6" fill="#174a85" />
        {/* scritta e pacco */}
        {festa === "pasqua"
          ? <g><ellipse cx="34" cy="47" rx="7" ry="9" fill="#ffd6e5" /><path d="M27 46 L41 46" stroke="#e2574c" strokeWidth="2" /><ellipse cx="47" cy="48" rx="6" ry="8" fill="#ffe8a3" /><path d="M41 50 L53 50" stroke="#2a9d8f" strokeWidth="2" /></g>
          : <><rect x="26" y="36" width="26" height="20" rx="3" fill="#c89b5f" /><path d="M26 44 L52 44 M39 36 L39 56" stroke="#a87b44" strokeWidth="2" /></>}
        <text x="60" y="52" fill={maschera && ["#ffffff", "#f4f1ea", "#f5c518", "#8ec5e8"].includes(maschera.corpo) ? "#1b2533" : "#fff"} fontSize="12" fontWeight="700" fontFamily="system-ui, sans-serif">FleetDSP</text>
        {/* parabrezza con gli occhi */}
        <path d="M124 42 L139 43 Q148 47 149 56 L124 56 Z" fill="#cfe6fb" />
        {maschera?.mascherina && <path d="M126 45 Q138 41 150 46 L150 55 Q138 52 126 55 Z" fill={maschera.mascherina} />}
        {maschera?.mascherina && <><circle cx="133" cy="50" r="3.8" fill="#fff" /><circle cx="143" cy="51" r="3.4" fill="#fff" /></>}
        <circle cx="133" cy="50" r="3.2" fill="#1b2533" /><circle cx="143" cy="51" r="2.8" fill="#1b2533" />
        <circle cx="134" cy="49" r="1" fill="#fff" /><circle cx="143.8" cy="50.2" r="0.9" fill="#fff" />
        {m.tipo === "temporale" && <path d="M129 44 L136 46 M140 46 L146 45" stroke="#1b2533" strokeWidth="1.4" />}
        {/* occhiali da sole */}
        {m.tipo === "sole" && !m.notte && <g><rect x="128" y="46" width="10" height="7" rx="2" fill="#1b2533" /><rect x="139.5" y="47" width="8.5" height="6.5" rx="2" fill="#1b2533" /><path d="M138 49 L139.5 49" stroke="#1b2533" strokeWidth="1.5" /></g>}
        {/* sorriso */}
        <path d="M140 64 Q146 68 151 63" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        {/* tergicristallo con la pioggia */}
        {pioggia && <path d="M126 56 L140 45" stroke="#1b2533" strokeWidth="1.6" strokeLinecap="round" className="furgoncino-tergi" />}
        {/* faro */}
        <circle cx="151" cy="66" r="3" fill={fari ? "#ffe680" : "#e8eef5"} />
        {/* neve sul tetto */}
        {m.tipo === "neve" && <path d="M14 30 Q20 18 40 22 Q60 14 82 21 Q104 15 126 26 L126 30 Z" fill="#fff" />}
        {/* travestimenti delle feste */}
        {maschera && <Cappello m={maschera} />}
        {festa === "pasqua" && <g><ellipse cx="58" cy="6" rx="6" ry="20" fill="#fff" stroke="#e8d6ff" strokeWidth="1.5" /><ellipse cx="58" cy="8" rx="2.6" ry="14" fill="#ffd6e5" /><ellipse cx="80" cy="6" rx="6" ry="20" fill="#fff" stroke="#e8d6ff" strokeWidth="1.5" transform="rotate(14 80 26)" /><ellipse cx="80" cy="8" rx="2.6" ry="14" fill="#ffd6e5" transform="rotate(14 80 26)" /></g>}
        {festa === "ferragosto" && <g><path d="M70 26 L70 -4" stroke="#6b4a2b" strokeWidth="2.5" /><path d="M36 0 Q70 -26 104 0 Z" fill="#e2574c" /><path d="M48 0 Q70 -22 70 -12 M92 0 Q70 -22 70 -12" stroke="#fff" strokeWidth="3" fill="none" /><circle cx="100" cy="51" r="9" fill="none" stroke="#f26b5b" strokeWidth="5" strokeDasharray="7 5" /></g>}
        {/* ruote */}
        {[44, 124].map((x) => (
          <g key={x} className="furgoncino-ruota" style={{ transformOrigin: `${x}px 78px` }}>
            <circle cx={x} cy="78" r="12" fill="#1b2533" /><circle cx={x} cy="78" r="5.5" fill="#cfd8e3" /><path d={`M${x - 5} 78 L${x + 5} 78`} stroke="#1b2533" strokeWidth="1.5" />
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Il cappello della maschera di Carnevale, sul tetto del furgoncino. */
function Cappello({ m }: { m: Maschera }) {
  const c = m.coloreCappello;
  if (m.cappello === "bicorno") return <path d="M36 26 Q70 -6 104 26 Q70 14 36 26 Z" fill={c} />;
  if (m.cappello === "tricorno") return <path d="M42 26 L58 8 L70 14 L82 8 L98 26 Z" fill={c} />;
  if (m.cappello === "cono") return <path d="M58 26 L70 -20 L82 26 Z" fill={c} stroke="#ccc" strokeWidth="1" />;
  if (m.cappello === "feluca") return <g><ellipse cx="70" cy="24" rx="40" ry="5" fill={c} /><path d="M50 24 Q70 0 90 24 Z" fill={c} /></g>;
  if (m.cappello === "piuma") return <g><path d="M42 26 L58 8 L70 14 L82 8 L98 26 Z" fill={c} /><path d="M80 10 Q96 -14 110 -8 Q96 -4 84 12 Z" fill="#e2574c" /></g>;
  if (m.cappello === "berretto") return <path d="M48 26 Q52 8 72 8 Q90 8 94 26 Z" fill={c} stroke="#aaa" strokeWidth="1" />;
  return null;
}
