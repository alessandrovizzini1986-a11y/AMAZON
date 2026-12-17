/**
 * Le scene di «Trova il pericolo», disegnate in vettoriale (400 × 240): niente foto e niente immagini delle slide.
 * I punti da toccare stanno nelle fermate (src/content/corsi/sicurezza/fermate.ts), in centesimi della scena:
 * se si sposta un disegno va spostato anche il suo punto (c'è un test sui confini).
 */
import type { ReactNode } from "react";

const PELLE = "#f2c9a0", BLU = "#2f4a7a", GIALLO = "#e6d23a", SCURO = "#27303f";

/** Una persona semplice: piedi in (x, y). `gilet` = alta visibilità. */
function Persona({ x, y, colore = BLU, gilet = false, children }: { x: number; y: number; colore?: string; gilet?: boolean; children?: ReactNode }) {
  return (
    <g>
      <line x1={x - 4} y1={y - 20} x2={x - 6} y2={y} stroke={SCURO} strokeWidth="5" strokeLinecap="round" />
      <line x1={x + 4} y1={y - 20} x2={x + 6} y2={y} stroke={SCURO} strokeWidth="5" strokeLinecap="round" />
      <rect x={x - 9} y={y - 46} width="18" height="28" rx="6" fill={gilet ? GIALLO : colore} />
      {gilet && <rect x={x - 9} y={y - 36} width="18" height="3" fill="#c9ced6" />}
      <circle cx={x} cy={y - 54} r="7.5" fill={PELLE} />
      {children}
    </g>
  );
}
const Scatola = ({ x, y, w = 26, h = 18, c = "#c99a5b" }: { x: number; y: number; w?: number; h?: number; c?: string }) => (
  <g><rect x={x} y={y} width={w} height={h} rx="2" fill={c} stroke="#8a6230" strokeWidth="1" /><line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#8a6230" strokeWidth="1" /></g>
);
/** Monopattino: ruota dietro in (x, y), manubrio in avanti. */
const Monopattino = ({ x, y, c = "#3aa58a" }: { x: number; y: number; c?: string }) => (
  <g stroke={c} strokeWidth="3.5" strokeLinecap="round" fill="none">
    <line x1={x} y1={y - 5} x2={x + 34} y2={y - 5} /><line x1={x + 34} y1={y - 5} x2={x + 28} y2={y - 46} /><line x1={x + 22} y1={y - 46} x2={x + 34} y2={y - 46} />
    <circle cx={x} cy={y} r="5" fill={SCURO} stroke="none" /><circle cx={x + 36} cy={y} r="5" fill={SCURO} stroke="none" />
  </g>
);

function Piazzale() {
  return (
    <>
      <rect width="400" height="240" fill="#1f2b47" /><rect y="150" width="400" height="90" fill="#3c4454" />
      {[[30, 22], [150, 34], [210, 14], [300, 28], [248, 60], [96, 16], [330, 70]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#dfe8ff" opacity=".8" />)}
      {/* magazzino */}
      <rect x="0" y="46" width="96" height="104" fill="#55607a" /><rect x="30" y="92" width="40" height="58" fill="#f0c25a" opacity=".85" /><rect x="0" y="40" width="96" height="8" fill="#48526a" />
      {/* lampione spento */}
      <line x1="360" y1="150" x2="360" y2="44" stroke="#8a93a6" strokeWidth="4" /><path d="M342 44 h36 l-6 -10 h-24 z" fill="#5c6474" /><path d="M346 46 L330 150 H390 L374 46 Z" fill="#0f1626" opacity=".45" />
      {/* furgone con la porta laterale aperta */}
      <rect x="232" y="92" width="118" height="72" rx="6" fill="#e9edf3" /><path d="M232 112 l-22 14 v38 h22 z" fill="#d5dbe5" /><path d="M228 116 l-14 10 v12 h14 z" fill="#7fa7d6" />
      <rect x="266" y="100" width="36" height="64" fill="#2a3140" /><rect x="304" y="100" width="20" height="64" fill="#cdd4df" />
      <circle cx="238" cy="166" r="10" fill={SCURO} /><circle cx="330" cy="166" r="10" fill={SCURO} />
      <rect x="264" y="170" width="40" height="7" rx="2" fill="#6b7384" /><path d="M268 172 h8 M282 174 h10 M296 172 h5" stroke="#9fd3ff" strokeWidth="2" strokeLinecap="round" />
      {/* chi porta troppi pacchi */}
      <Persona x={116} y={182} gilet />
      <Scatola x={102} y={118} /><Scatola x={103} y={100} /><Scatola x={101} y={82} /><Scatola x={104} y={64} w={24} />
      {/* ghiaccio */}
      <ellipse cx="180" cy="206" rx="36" ry="9" fill="#bfe3ff" opacity=".85" /><path d="M158 204 q10 -5 22 0 M184 208 q8 -3 18 0" stroke="#fff" strokeWidth="1.5" fill="none" />
      {/* reggetta a terra */}
      <path d="M26 214 q12 -16 26 -4 q10 10 24 -6" stroke="#f2d14a" strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M34 218 q14 6 30 -2" stroke="#f2d14a" strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  );
}

function Roll() {
  return (
    <>
      <rect width="400" height="240" fill="#e6ebf2" /><path d="M0 216 L400 200 V240 H0 Z" fill="#c3cbd6" /><path d="M150 224 l30 -1.200 M190 222.400 l30 -1.200" stroke="#98a2b3" strokeWidth="1.5" />
      <path d="M118 232 l26 -1 l-8 -5" stroke="#98a2b3" strokeWidth="2" fill="none" />
      {/* furgone, portellone aperto */}
      <rect x="264" y="52" width="136" height="150" rx="6" fill="#f5f7fa" stroke="#aeb7c4" /><rect x="274" y="62" width="126" height="130" fill="#2a3140" /><rect x="262" y="190" width="138" height="10" fill="#8e97a6" />
      <Scatola x={340} y={150} w={40} h={30} /><Scatola x={346} y={122} w={32} h={26} />
      {/* roll container carico oltre gli occhi */}
      <g stroke="#6f7a8c" strokeWidth="2.500" fill="none"><rect x="160" y="74" width="78" height="128" /><path d="M160 106 h78 M160 138 h78 M160 170 h78 M186 74 v128 M212 74 v128" /></g>
      <circle cx="172" cy="210" r="6" fill={SCURO} /><circle cx="226" cy="210" r="6" fill={SCURO} />
      <Scatola x={166} y={148} w={34} h={24} /><Scatola x={202} y={150} w={30} h={22} /><Scatola x={168} y={114} w={62} h={24} /><Scatola x={166} y={80} w={40} h={26} /><Scatola x={208} y={84} w={26} h={22} />
      <Scatola x={164} y={52} w={44} h={22} /><Scatola x={170} y={32} w={36} h={20} /><Scatola x={210} y={46} w={26} h={28} /><Scatola x={178} y={14} w={30} h={18} />
      {/* chi tira camminando all'indietro, guanti in tasca */}
      <Persona x={84} y={206} gilet>
        <path d="M92 174 L160 128" stroke={GIALLO} strokeWidth="6" strokeLinecap="round" /><circle cx="160" cy="128" r="5" fill={PELLE} />
        <path d="M88 186 l8 -10 M92 188 l9 -9" stroke="#e8792b" strokeWidth="4" strokeLinecap="round" />
        <path d="M66 144 h-22 m7 -6 l-7 6 l7 6" stroke="#7b8496" strokeWidth="2.500" fill="none" strokeLinecap="round" />
      </Persona>
      {/* chi tiene il roll dalla parte del furgone: la mano nel varco */}
      <Persona x={296} y={190} colore="#5a6b8c"><path d="M288 152 L252 122" stroke="#5a6b8c" strokeWidth="6" strokeLinecap="round" /><circle cx="251" cy="121" r="5.500" fill={PELLE} /></Persona>
    </>
  );
}

function Incrocio() {
  return (
    <>
      <rect width="400" height="240" fill="#2a3358" /><circle cx="352" cy="38" r="14" fill="#f4e9b8" /><rect y="205" width="400" height="35" fill="#3f4550" /><path d="M140 224 h30 M200 224 h30 M260 224 h30 M320 224 h30" stroke="#e9e9e9" strokeWidth="3" />
      {/* la station con l'uscita di emergenza */}
      <rect x="0" y="24" width="132" height="181" fill="#56617c" /><rect x="0" y="18" width="132" height="8" fill="#48526a" />
      <rect x="26" y="112" width="44" height="93" fill="#2f9e64" /><rect x="30" y="96" width="36" height="13" rx="2" fill="#2f9e64" /><path d="M40 106 l4 -6 l5 3 M44 100 l-1 6 M52 102 h8 m-3 -3 l3 3 l-3 3" stroke="#fff" strokeWidth="1.600" fill="none" strokeLinecap="round" />
      <Monopattino x={30} y={200} c="#d9dee8" />
      {/* monopattino in carica alla presa */}
      <rect x="116" y="162" width="10" height="12" rx="2" fill="#f1f3f6" /><Monopattino x={86} y={200} c="#e8792b" /><path d="M118 172 q-4 18 -14 22" stroke="#111" strokeWidth="2" fill="none" /><path d="M108 178 l-5 9 h6 l-4 9" stroke="#ffd83a" strokeWidth="2.500" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* in due sul monopattino, senza casco */}
      <Monopattino x={150} y={200} />
      <Persona x={160} y={192} colore="#c2566d" /><Persona x={178} y={190} colore="#3d7fb8"><path d="M184 152 L178 150" stroke="#3d7fb8" strokeWidth="5" strokeLinecap="round" /></Persona>
      {/* in bici con il telefono e le cuffie */}
      <g stroke="#c9ced6" strokeWidth="3" fill="none"><circle cx="282" cy="190" r="14" /><circle cx="332" cy="190" r="14" /><path d="M282 190 L300 164 L324 164 L332 190 M300 164 L312 190 L282 190 M324 164 l-2 -12 h8" /></g>
      <rect x="295" y="118" width="18" height="28" rx="6" fill="#7a5ab8" /><path d="M300 146 L312 186" stroke={SCURO} strokeWidth="5" strokeLinecap="round" /><circle cx="304" cy="110" r="7.500" fill={PELLE} />
      <path d="M296 108 a8 8 0 0 1 16 0" stroke="#111" strokeWidth="2.500" fill="none" /><rect x="293" y="106" width="4" height="7" rx="2" fill="#111" /><rect x="311" y="106" width="4" height="7" rx="2" fill="#111" />
      <path d="M310 126 L320 104" stroke="#7a5ab8" strokeWidth="5" strokeLinecap="round" /><rect x="316" y="90" width="9" height="15" rx="2" fill="#111" /><rect x="317.500" y="92" width="6" height="10" fill="#9fd3ff" />
      <line x1="388" y1="205" x2="388" y2="70" stroke="#8a93a6" strokeWidth="4" /><circle cx="388" cy="66" r="7" fill="#ffe9a3" />
    </>
  );
}

function Scale() {
  const gradini = Array.from({ length: 8 }, (_, i) => `M${20 + 40 * i} ${60 + 20 * i} h40 v20`).join(" ");
  return (
    <>
      <rect width="400" height="240" fill="#e9edf3" />
      <path d={`M0 60 H20 ${Array.from({ length: 8 }, (_, i) => `H${60 + 40 * i} V${80 + 20 * i}`).join(" ")} H400 V240 H0 Z`} fill="#b9c2cf" /><path d={gradini} stroke="#8f99a8" strokeWidth="2" fill="none" />
      <path d="M20 22 L340 182" stroke="#6b7384" strokeWidth="4" strokeLinecap="round" />{[60, 140, 220, 300].map((x) => <line key={x} x1={x} y1={42 + (x - 60) / 2} x2={x} y2={80 + (x - 60) / 2} stroke="#6b7384" strokeWidth="3" />)}
      {/* pianerottolo con la porta e gli scatoloni davanti */}
      <rect x="328" y="100" width="72" height="8" fill="#8f99a8" /><rect x="346" y="34" width="38" height="66" fill="#2f9e64" /><rect x="350" y="20" width="30" height="11" rx="2" fill="#2f9e64" /><path d="M358 28 h12 m-4 -3 l4 3 l-4 3" stroke="#fff" strokeWidth="1.600" fill="none" strokeLinecap="round" />
      <Scatola x={340} y={78} w={28} h={22} /><Scatola x={364} y={82} w={24} h={18} /><Scatola x={346} y={58} w={26} h={20} />
      {/* chi corre */}
      <g transform="rotate(14 68 60)"><Persona x={68} y={80} colore="#c2566d" /></g><path d="M34 34 h14 M30 46 h14 M36 58 h10" stroke="#7b8496" strokeWidth="2.500" strokeLinecap="round" />
      {/* chi filma */}
      <Persona x={156} y={120} colore="#3d7fb8"><path d="M162 84 L174 70" stroke="#3d7fb8" strokeWidth="5" strokeLinecap="round" /><rect x="170" y="56" width="10" height="16" rx="2" fill="#111" /><rect x="171.500" y="58" width="7" height="11" fill="#9fd3ff" /></Persona>
      {/* chi torna su per lo zaino */}
      <Persona x={236} y={160} colore="#7a5ab8"><path d="M214 118 l-16 -9 m9 -2 l-9 2 l3 9" stroke="#d6453d" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></Persona>
      <g transform="translate(222 58)"><rect x="0" y="0" width="34" height="26" rx="8" fill="#fff" stroke="#98a2b3" /><rect x="10" y="7" width="14" height="14" rx="4" fill="#e8792b" /><path d="M13 7 q4 -6 8 0" stroke="#e8792b" strokeWidth="2" fill="none" /><circle cx="16" cy="31" r="3" fill="#fff" stroke="#98a2b3" /><circle cx="15" cy="39" r="2" fill="#fff" stroke="#98a2b3" /></g>
      {/* chi spinge per passare */}
      <Persona x={326} y={200} colore="#3aa58a" /><Persona x={306} y={200} colore="#b8743d"><path d="M312 164 L322 162" stroke="#b8743d" strokeWidth="5" strokeLinecap="round" /><path d="M286 150 h-10 M288 160 h-12" stroke="#7b8496" strokeWidth="2.500" strokeLinecap="round" /></Persona>
    </>
  );
}

function Prodotti() {
  return (
    <>
      <rect width="400" height="240" fill="#eef2f6" /><rect y="192" width="400" height="48" fill="#cdd5de" />
      {/* scaffale */}
      <g fill="#8c95a4"><rect x="20" y="30" width="6" height="162" /><rect x="170" y="30" width="6" height="162" /><rect x="20" y="84" width="156" height="6" /><rect x="20" y="132" width="156" height="6" /></g>
      <rect x="34" y="50" width="20" height="34" rx="3" fill="#f2f2f2" stroke="#98a2b3" /><rect x="36" y="60" width="16" height="12" fill="#d6453d" /><rect x="40" y="44" width="8" height="7" fill="#98a2b3" />
      {/* bottiglia d'acqua con il detergente dentro */}
      <path d="M60 84 v-26 q0 -6 4 -8 v-6 h8 v6 q4 2 4 8 v26 z" fill="#dff2ff" stroke="#7fb3d9" /><path d="M61 83 v-16 h14 v16 z" fill="#3f8ee0" /><rect x="63" y="40" width="10" height="5" rx="1" fill="#3f8ee0" />
      <rect x="92" y="54" width="22" height="30" rx="3" fill="#f5e39a" stroke="#98a2b3" /><rect x="95" y="62" width="16" height="10" fill="#fff" /><rect x="124" y="48" width="24" height="36" rx="3" fill="#cfe8d2" stroke="#98a2b3" /><rect x="127" y="58" width="18" height="12" fill="#fff" />
      <rect x="34" y="104" width="26" height="28" rx="3" fill="#f2f2f2" stroke="#98a2b3" /><rect x="37" y="112" width="20" height="10" fill="#e8792b" /><rect x="70" y="100" width="22" height="32" rx="3" fill="#d9e2f2" stroke="#98a2b3" />
      {/* panino e bicchiere tra i prodotti */}
      <path d="M120 126 q14 -14 30 0 z" fill="#d9a45b" /><rect x="120" y="126" width="30" height="3" fill="#6fae4f" /><rect x="120" y="129" width="30" height="3" rx="1.500" fill="#d9a45b" /><path d="M154 112 h12 l-2 20 h-8 z" fill="#fff" stroke="#98a2b3" />
      {/* due prodotti versati nello stesso secchio */}
      <path d="M140 170 h40 l-5 34 h-30 z" fill="#5b8bd0" /><path d="M140 170 h40" stroke="#3d6aa8" strokeWidth="3" />
      <g transform="rotate(38 128 146)"><rect x="118" y="132" width="20" height="30" rx="3" fill="#f2f2f2" stroke="#98a2b3" /><rect x="121" y="140" width="14" height="9" fill="#3f8ee0" /></g>
      <g transform="rotate(-38 192 146)"><rect x="182" y="132" width="20" height="30" rx="3" fill="#f5e39a" stroke="#98a2b3" /><rect x="185" y="140" width="14" height="9" fill="#d6453d" /></g>
      <path d="M150 162 q-6 -10 2 -18 M162 160 q8 -12 0 -22 M172 162 q8 -8 2 -16" stroke="#9fb86a" strokeWidth="2.500" fill="none" strokeLinecap="round" />
      {/* collo che perde verso il tombino */}
      <Scatola x={214} y={166} w={44} h={34} /><path d="M232 200 q-8 8 6 10 q22 2 34 -4" stroke="#7fc36a" strokeWidth="6" fill="none" strokeLinecap="round" /><path d="M226 178 l6 22" stroke="#7fc36a" strokeWidth="3" />
      <rect x="262" y="198" width="40" height="18" rx="2" fill="#5c6474" /><path d="M268 201 v12 M276 201 v12 M284 201 v12 M292 201 v12" stroke="#2a3140" strokeWidth="2.500" />
      {/* bombolette accanto alla stufetta */}
      <rect x="296" y="122" width="100" height="6" fill="#8c95a4" /><rect x="300" y="128" width="5" height="64" fill="#8c95a4" /><rect x="388" y="128" width="5" height="64" fill="#8c95a4" />
      <rect x="352" y="74" width="40" height="48" rx="4" fill="#4a5262" />{[84, 94, 104, 112].map((y) => <line key={y} x1="358" y1={y} x2="386" y2={y} stroke="#ff7a2e" strokeWidth="4" strokeLinecap="round" />)}
      <path d="M346 70 q-4 -8 2 -14 M358 62 q-4 -8 2 -14" stroke="#ff9a5a" strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="318" y="86" width="12" height="36" rx="3" fill="#d6453d" /><rect x="321" y="78" width="6" height="8" fill="#98a2b3" /><rect x="334" y="92" width="12" height="30" rx="3" fill="#3aa58a" /><rect x="337" y="84" width="6" height="8" fill="#98a2b3" />
    </>
  );
}

export const SCENE: Record<string, { titolo: string; disegno: () => ReactNode }> = {
  piazzale: { titolo: "Il piazzale, una sera d'inverno", disegno: Piazzale },
  roll: { titolo: "Lo scarico di un roll container", disegno: Roll },
  incrocio: { titolo: "Davanti alla station, alle sei di sera", disegno: Incrocio },
  scale: { titolo: "Le scale durante l'evacuazione", disegno: Scale },
  prodotti: { titolo: "L'angolo delle pulizie in magazzino", disegno: Prodotti },
};
