/**
 * Calendario della neve nella pagina di accesso (piccolo: si carica sempre; il motore solo quando serve).
 * - Dicembre: nevica per tutti. Con qualche tocco sullo schermo si costruisce il pupazzo di neve, che resta vivo.
 * - 1–6 gennaio: chi l'ha costruito lo ritrova che saluta.
 * - Dal 7 gennaio: alla prima visita vola via portandosi tutta la neve, poi basta fino al dicembre dopo.
 */
export type Fase = "nevica" | "saluta" | "vola";
export type StatoPupazzo = { stagione: number; vivo: boolean; volato: boolean };
export const CHIAVE_PUPAZZO = "fleet:pupazzo";
/** "1" = chi usa questo computer ha fermato la neve (pulsante "Ferma la neve"): il motore non si scarica nemmeno. */
export const CHIAVE_SPENTA = "fleet:neve-spenta";

/** La stagione è l'anno del dicembre: gennaio 2027 appartiene alla stagione 2026. */
export const stagioneDi = (d: Date) => (d.getMonth() === 11 ? d.getFullYear() : d.getFullYear() - 1);

export function faseNeve(d: Date, s: StatoPupazzo | null): Fase | null {
  const mio = s && s.stagione === stagioneDi(d) ? s : null;
  if (d.getMonth() === 11) return "nevica";
  if (d.getMonth() === 0 && mio?.vivo && !mio.volato) return d.getDate() < 7 ? "saluta" : "vola";
  return null;
}

/** Per provarla fuori stagione: /login?neve=dicembre, ?neve=gennaio, ?neve=7gennaio, ?neve=ricomincia, oppure un giorno preciso: ?neve=25-12. */
export function dataDiProva(v: string | null, oggi: Date): Date | null {
  const st = stagioneDi(oggi);
  if (v === "dicembre" || v === "ricomincia") return new Date(st, 11, 15, 12);
  if (v === "gennaio") return new Date(st + 1, 0, 3, 12);
  if (v === "7gennaio") return new Date(st + 1, 0, 7, 12);
  const m = /^(\d{1,2})-(12|01)$/.exec(v ?? "");
  if (m) return m[2] === "12" ? new Date(st, 11, Number(m[1]), 12) : new Date(st + 1, 0, Number(m[1]), 12);
  return null;
}
