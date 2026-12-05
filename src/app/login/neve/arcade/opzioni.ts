/** Opzioni del mini gioco (menu Opzioni), salvate sul computer. */
export type Vibrazione = "off" | "leggera" | "forte";
export type Opzioni = {
  musica: boolean; volMusica: number; effetti: boolean; volEffetti: number;
  vibrazione: Vibrazione; scossa: boolean; crt: boolean; aiuti: boolean; rilassato: boolean;
  /** tasto in più per saltare e consegnare (oltre a Spazio, ↑ e Invio) */
  tasto: string;
};
export const CHIAVE_OPZIONI = "fleet:arcade-opzioni";

export function opzioniBase(ridotto: boolean): Opzioni {
  return { musica: true, volMusica: 0.5, effetti: true, volEffetti: 0.7, vibrazione: "leggera", scossa: !ridotto, crt: false, aiuti: true, rilassato: false, tasto: "z" };
}

/** legge le opzioni salvate, tenendo solo i valori validi */
export function leggiOpzioni(raw: string | null, ridotto: boolean): Opzioni {
  const o = opzioniBase(ridotto);
  let v: Partial<Record<keyof Opzioni, unknown>> = {};
  try { v = raw ? JSON.parse(raw) : {}; } catch { v = {}; }
  for (const k of ["musica", "effetti", "scossa", "crt", "aiuti", "rilassato"] as const) if (typeof v[k] === "boolean") o[k] = v[k] as boolean;
  for (const k of ["volMusica", "volEffetti"] as const) if (typeof v[k] === "number" && (v[k] as number) >= 0 && (v[k] as number) <= 1) o[k] = v[k] as number;
  if (v.vibrazione === "off" || v.vibrazione === "leggera" || v.vibrazione === "forte") o.vibrazione = v.vibrazione;
  if (typeof v.tasto === "string" && v.tasto.length >= 1 && v.tasto.length <= 12 && v.tasto !== "Escape" && v.tasto !== "Tab") o.tasto = v.tasto;
  return o;
}

/** nome leggibile di un tasto */
export const nomeTasto = (k: string) => (k === " " ? "Spazio" : k.length === 1 ? k.toUpperCase() : k.replace("Arrow", "Freccia ").replace("Shift", "Maiusc").replace("Control", "Ctrl"));
