"use client";

import { createContext, useContext } from "react";
import { bloccato } from "./navModel";

const Nascoste = createContext<string[]>([]);
const Apribili = createContext<string[] | null>(null);
/** Chi ha un ruolo con poche pagine (`ruoloChiuso`) non ha voci nascoste: per lui vale l'elenco di quelle che apre. */
const Solo = createContext(false);

/**
 * Le voci di menu che questo utente non può aprire: le "i" non propongono come fonte una pagina che non vedrebbe. `apribili` = le
 * pagine che apre davvero (`pagineApribili`): le zone di caricamento non propongono di portare un file in un'altra.
 */
export function FontiVisibili({ nascoste, apribili, solo, children }: { nascoste: string[]; apribili: string[]; solo: boolean; children: React.ReactNode }) {
  return <Nascoste.Provider value={nascoste}><Apribili.Provider value={apribili}><Solo.Provider value={solo}>{children}</Solo.Provider></Apribili.Provider></Nascoste.Provider>;
}
/** Gli indirizzi delle pagine che l'utente apre; null fuori dal guscio, dove non si sa. */
export const usePagineApribili = () => useContext(Apribili);
/** Dice se l'utente può aprire quella pagina. */
export function usePuoAprire() {
  const n = useContext(Nascoste), a = useContext(Apribili), solo = useContext(Solo);
  return (href: string) => { const p = href.split(/[?#]/)[0]; return solo ? !!a?.includes(p) : !bloccato(p, n); };
}
