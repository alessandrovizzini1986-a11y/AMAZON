"use client";

import { createContext, useContext } from "react";
import { bloccato } from "./navModel";

const Nascoste = createContext<string[]>([]);
const Apribili = createContext<string[] | null>(null);

/**
 * Le voci di menu che questo utente non può aprire: le "i" non propongono come fonte una pagina che non vedrebbe. `apribili` = le
 * pagine che apre davvero (`pagineApribili`): le zone di caricamento non propongono di portare un file in un'altra.
 */
export function FontiVisibili({ nascoste, apribili, children }: { nascoste: string[]; apribili: string[]; children: React.ReactNode }) {
  return <Nascoste.Provider value={nascoste}><Apribili.Provider value={apribili}>{children}</Apribili.Provider></Nascoste.Provider>;
}
/** Gli indirizzi delle pagine che l'utente apre; null fuori dal guscio, dove non si sa. */
export const usePagineApribili = () => useContext(Apribili);
/** Dice se l'utente può aprire quella pagina. */
export function usePuoAprire() {
  const n = useContext(Nascoste);
  return (href: string) => !bloccato(href.split(/[?#]/)[0], n);
}
