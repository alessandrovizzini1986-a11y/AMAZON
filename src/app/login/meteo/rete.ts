/**
 * Lettura del meteo da Open-Meteo, dal browser (docs/ux-guida/PROMPT_meteo_login.md): copia valida 30 minuti, posizione
 * solo se la persona l'ha data per il meteo. La usano il meteo dopo le feste e il pupazzo di neve («nevica anche fuori»).
 */
import { CHIAVE_METEO, CHIAVE_POSIZIONE, SEDE, copiaValida, daRisposta, urlMeteo, type Meteo } from "./meteo";

export const leggi = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
export const scrivi = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* niente */ } };

export async function meteoDa(lat: number, lon: number, dove: string): Promise<Meteo | null> {
  const c = leggi<{ ora: number; dove: string; meteo: Meteo }>(CHIAVE_METEO);
  if (c && copiaValida(c, dove, Date.now())) return c.meteo;
  try {
    const r = await fetch(urlMeteo(lat, lon), { cache: "no-store" });
    if (!r.ok) return c?.meteo ?? null;
    const m = daRisposta(await r.json(), dove);
    if (m) scrivi(CHIAVE_METEO, { ora: Date.now(), dove, meteo: m });
    return m;
  } catch { return c?.meteo ?? null; }
}

export const posizione = () => new Promise<GeolocationPosition>((ok, ko) => navigator.geolocation.getCurrentPosition(ok, ko, { maximumAge: 30 * 60_000, timeout: 10_000, enableHighAccuracy: false }));

/** La posizione, solo se la persona l'ha già data per il meteo e il browser la concede ancora (nessuna nuova richiesta). */
export async function posizioneGiaData(): Promise<GeolocationPosition | null> {
  if (leggi<string>(CHIAVE_POSIZIONE) !== "si" || !("geolocation" in navigator)) return null;
  const stato = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
  return stato?.state === "granted" ? posizione().catch(() => null) : null;
}

/** Il meteo della sede (Bologna), senza chiedere niente. */
export const meteoSede = () => meteoDa(SEDE.lat, SEDE.lon, SEDE.nome);
