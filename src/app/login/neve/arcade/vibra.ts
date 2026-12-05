/**
 * Vibrazione del mini gioco: telefono (navigator.vibrate, Android) e controller (Gamepad API, "dual-rumble",
 * motore forte e debole separati). Su iPhone e su molti computer non c'è: il gioco resta uguale.
 */
import type { Vibrazione } from "./opzioni";

export type Scossa = "salto" | "pacco" | "consegna" | "perfetta" | "colpo" | "multa" | "unoUp" | "clear" | "gameover" | "menu";
/** [schema per il telefono in ms (vibra, pausa, vibra…), durata, motore forte, motore debole] */
const SCHEMI: Record<Scossa, [number[], number, number, number]> = {
  salto: [[8], 40, 0, 0.25],
  pacco: [[6], 35, 0, 0.3],
  consegna: [[14, 30, 10], 120, 0.2, 0.5],
  perfetta: [[10, 25, 10, 25, 22], 200, 0.35, 0.8],
  colpo: [[70, 40, 110], 260, 1, 0.6],
  multa: [[25, 30, 25, 30, 25], 220, 0.5, 0.9],
  unoUp: [[15, 30, 15, 30, 40], 250, 0.2, 0.7],
  clear: [[20, 40, 20, 40, 90], 400, 0.4, 0.8],
  gameover: [[200, 100, 350], 700, 1, 0.3],
  menu: [[5], 25, 0, 0.15],
};

export const vibrazioneDisponibile = () => typeof navigator !== "undefined" && (typeof navigator.vibrate === "function" || [...(navigator.getGamepads?.() ?? [])].some((g) => g?.vibrationActuator));

export function vibra(s: Scossa, livello: Vibrazione) {
  if (livello === "off" || typeof navigator === "undefined") return;
  const [schema, dur, forte, debole] = SCHEMI[s], k = livello === "forte" ? 1 : 0.55;
  try { navigator.vibrate?.(schema.map((ms, i) => (i % 2 ? ms : Math.round(ms * (livello === "forte" ? 1.5 : 1))))); } catch { /* niente */ }
  for (const g of navigator.getGamepads?.() ?? []) {
    const a = g?.vibrationActuator as (GamepadHapticActuator & { playEffect?: (t: string, p: object) => Promise<unknown> }) | null | undefined;
    if (a?.playEffect) a.playEffect("dual-rumble", { duration: dur, startDelay: 0, strongMagnitude: forte * k, weakMagnitude: debole * k }).catch(() => undefined);
  }
}
